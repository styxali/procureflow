// ==============================================================================
// Connection Budget Contract & Invariant Validation
//
// ProcureFlow Database Connection Architecture:
// Application pg.Pool
//     -> PgBouncer clients (Client Admission Budget)
//     -> PgBouncer server pools (PostgreSQL Backend Budget)
//     -> PostgreSQL backend slots
//
// These represent TWO DISTINCT budgets governed by different constraints.
// ==============================================================================

export interface PgBouncerServerPoolConfig {
  readonly database: string;
  readonly user: string;
  readonly poolSize: number;
  readonly reservePoolSize: number;
  readonly minPoolSize?: number; // Floor inside poolSize; NOT additional capacity
}

export interface ConnectionBudgetSettings {
  // --- Client Admission Budget Parameters ---
  readonly applicationInstances: number;
  readonly applicationPoolMax: number;
  readonly operationalPgBouncerClients: number;
  readonly clientSafetyHeadroom: number;
  readonly pgbouncerMaxClientConn: number;

  // --- PostgreSQL Backend Budget Parameters ---
  readonly postgresMaxConnections: number;
  readonly superuserReservedConnections: number;
  readonly reservedConnections: number;
  readonly migratorDirectConnections: number;
  readonly operationalDirectConnections: number;
  readonly backendSafetyHeadroom: number;

  // --- PgBouncer Server Pool Modeling (per database/user) ---
  readonly serverPools: readonly PgBouncerServerPoolConfig[];
}

export const DEFAULT_BUDGET_SETTINGS: ConnectionBudgetSettings = {
  // Client Admission defaults (2 application instances * 10 pool + 10 operational + 10 headroom = 40 <= 100)
  applicationInstances: 2,
  applicationPoolMax: 10,
  operationalPgBouncerClients: 10,
  clientSafetyHeadroom: 10,
  pgbouncerMaxClientConn: 100,

  // PostgreSQL Backend defaults (60 max - 3 superuser - 2 reserved = 55 regular slots)
  postgresMaxConnections: 60,
  superuserReservedConnections: 3,
  reservedConnections: 2,
  migratorDirectConnections: 5,
  operationalDirectConnections: 5,
  backendSafetyHeadroom: 10,

  // Single authoritative database/user server pool: (procureflow, procureflow_app)
  // pool_size = 15, reserve_pool_size = 5 -> max 20 server connections
  // Total backend demanded = 20 + 5 + 5 + 10 = 40 <= 55 regular slots
  serverPools: [
    {
      database: "procureflow",
      user: "procureflow_app",
      poolSize: 15,
      reservePoolSize: 5,
      minPoolSize: 2,
    },
  ],
};

export interface ClientAdmissionBudgetSummary {
  readonly applicationInstances: number;
  readonly applicationPoolMax: number;
  readonly applicationClientConnections: number;
  readonly operationalPgBouncerClients: number;
  readonly clientSafetyHeadroom: number;
  readonly totalClientAdmissionRequired: number;
  readonly pgbouncerMaxClientConn: number;
  readonly clientCapacitySurplus: number;
}

export interface PostgresBackendBudgetSummary {
  readonly postgresMaxConnections: number;
  readonly superuserReservedConnections: number;
  readonly reservedConnections: number;
  readonly regularPostgresSlots: number;
  readonly serverPoolCount: number;
  readonly sumPgBouncerServerConnections: number;
  readonly migratorDirectConnections: number;
  readonly operationalDirectConnections: number;
  readonly backendSafetyHeadroom: number;
  readonly totalBackendDemanded: number;
  readonly backendSlotsSurplus: number;
}

export interface ConnectionBudgetResult {
  readonly isValid: boolean;
  readonly clientBudget: ClientAdmissionBudgetSummary;
  readonly backendBudget: PostgresBackendBudgetSummary;
  readonly violations: readonly string[];
}

/**
 * Validates dual connection budgets:
 * 1. PgBouncer Client Admission Budget
 * 2. PostgreSQL Backend Slot Budget
 */
export function validateConnectionBudget(
  settings: Partial<ConnectionBudgetSettings> = {},
): ConnectionBudgetResult {
  const merged: ConnectionBudgetSettings = {
    ...DEFAULT_BUDGET_SETTINGS,
    ...settings,
    serverPools: settings.serverPools ?? DEFAULT_BUDGET_SETTINGS.serverPools,
  };

  const violations: string[] = [];

  // --- Parameter sanity checks ---
  if (merged.applicationInstances <= 0) {
    violations.push("applicationInstances must be positive");
  }
  if (merged.applicationPoolMax <= 0) {
    violations.push("applicationPoolMax must be positive");
  }
  if (merged.operationalPgBouncerClients < 0) {
    violations.push("operationalPgBouncerClients cannot be negative");
  }
  if (merged.clientSafetyHeadroom < 0) {
    violations.push("clientSafetyHeadroom cannot be negative");
  }
  if (merged.pgbouncerMaxClientConn <= 0) {
    violations.push("pgbouncerMaxClientConn must be positive");
  }

  if (merged.postgresMaxConnections <= 0) {
    violations.push("postgresMaxConnections must be positive");
  }
  if (merged.superuserReservedConnections < 0) {
    violations.push("superuserReservedConnections cannot be negative");
  }
  if (merged.reservedConnections < 0) {
    violations.push("reservedConnections cannot be negative");
  }
  if (merged.migratorDirectConnections < 0) {
    violations.push("migratorDirectConnections cannot be negative");
  }
  if (merged.operationalDirectConnections < 0) {
    violations.push("operationalDirectConnections cannot be negative");
  }
  if (merged.backendSafetyHeadroom < 0) {
    violations.push("backendSafetyHeadroom cannot be negative");
  }
  if (merged.serverPools.length === 0) {
    violations.push("At least one PgBouncer server pool must be configured");
  }

  // --- 1. Client / PgBouncer Admission Budget ---
  const applicationClientConnections = merged.applicationInstances * merged.applicationPoolMax;
  const totalClientAdmissionRequired =
    applicationClientConnections + merged.operationalPgBouncerClients + merged.clientSafetyHeadroom;
  const clientCapacitySurplus = merged.pgbouncerMaxClientConn - totalClientAdmissionRequired;

  if (totalClientAdmissionRequired > merged.pgbouncerMaxClientConn) {
    violations.push(
      `Client admission capacity exceeded: required client connections (${totalClientAdmissionRequired} = ${merged.applicationInstances} inst * ${merged.applicationPoolMax} pool + ${merged.operationalPgBouncerClients} op + ${merged.clientSafetyHeadroom} headroom) exceeds pgbouncer_max_client_conn (${merged.pgbouncerMaxClientConn})`,
    );
  }

  // --- 2. PostgreSQL Backend Budget ---
  const regularPostgresSlots =
    merged.postgresMaxConnections -
    merged.superuserReservedConnections -
    merged.reservedConnections;

  if (regularPostgresSlots <= 0) {
    violations.push(
      `Reserved slots (${merged.superuserReservedConnections} superuser + ${merged.reservedConnections} reserved) consume all postgresMaxConnections (${merged.postgresMaxConnections})`,
    );
  }

  // Evaluate each PgBouncer server pool (per database/user)
  let sumPgBouncerServerConnections = 0;
  for (const pool of merged.serverPools) {
    if (pool.poolSize <= 0) {
      violations.push(`Server pool (${pool.database}/${pool.user}) poolSize must be positive`);
    }
    if (pool.reservePoolSize < 0) {
      violations.push(
        `Server pool (${pool.database}/${pool.user}) reservePoolSize cannot be negative`,
      );
    }
    if (pool.minPoolSize !== undefined) {
      if (pool.minPoolSize < 0) {
        violations.push(
          `Server pool (${pool.database}/${pool.user}) minPoolSize cannot be negative`,
        );
      }
      if (pool.minPoolSize > pool.poolSize) {
        violations.push(
          `Server pool (${pool.database}/${pool.user}) minPoolSize (${pool.minPoolSize}) cannot exceed poolSize (${pool.poolSize})`,
        );
      }
    }
    // min_pool_size is NOT additional capacity; it is a floor within pool_size.
    const serverPoolMax = pool.poolSize + pool.reservePoolSize;
    sumPgBouncerServerConnections += serverPoolMax;
  }

  const totalBackendDemanded =
    sumPgBouncerServerConnections +
    merged.migratorDirectConnections +
    merged.operationalDirectConnections +
    merged.backendSafetyHeadroom;
  const backendSlotsSurplus = regularPostgresSlots - totalBackendDemanded;

  if (totalBackendDemanded > regularPostgresSlots) {
    violations.push(
      `PostgreSQL backend capacity exceeded: required slots (${totalBackendDemanded} = ${sumPgBouncerServerConnections} pgbouncer_server + ${merged.migratorDirectConnections} migrator + ${merged.operationalDirectConnections} op + ${merged.backendSafetyHeadroom} headroom) exceeds regular_postgres_slots (${regularPostgresSlots} = ${merged.postgresMaxConnections} max - ${merged.superuserReservedConnections} superuser - ${merged.reservedConnections} reserved)`,
    );
  }

  // Multiplexing invariant: PgBouncer server pool ceiling must be smaller than client admission limit
  if (sumPgBouncerServerConnections >= merged.pgbouncerMaxClientConn) {
    violations.push(
      `PgBouncer multiplexing violated: server pool ceiling (${sumPgBouncerServerConnections}) must be strictly less than client admission limit (${merged.pgbouncerMaxClientConn})`,
    );
  }

  const clientBudget: ClientAdmissionBudgetSummary = {
    applicationInstances: merged.applicationInstances,
    applicationPoolMax: merged.applicationPoolMax,
    applicationClientConnections,
    operationalPgBouncerClients: merged.operationalPgBouncerClients,
    clientSafetyHeadroom: merged.clientSafetyHeadroom,
    totalClientAdmissionRequired,
    pgbouncerMaxClientConn: merged.pgbouncerMaxClientConn,
    clientCapacitySurplus,
  };

  const backendBudget: PostgresBackendBudgetSummary = {
    postgresMaxConnections: merged.postgresMaxConnections,
    superuserReservedConnections: merged.superuserReservedConnections,
    reservedConnections: merged.reservedConnections,
    regularPostgresSlots,
    serverPoolCount: merged.serverPools.length,
    sumPgBouncerServerConnections,
    migratorDirectConnections: merged.migratorDirectConnections,
    operationalDirectConnections: merged.operationalDirectConnections,
    backendSafetyHeadroom: merged.backendSafetyHeadroom,
    totalBackendDemanded,
    backendSlotsSurplus,
  };

  return {
    isValid: violations.length === 0,
    clientBudget,
    backendBudget,
    violations,
  };
}

/**
 * Asserts connection budget coherence, throwing an error on violation.
 */
export function assertConnectionBudgetValid(settings?: Partial<ConnectionBudgetSettings>): void {
  const result = validateConnectionBudget(settings);
  if (!result.isValid) {
    throw new Error(
      `Connection budget contract violated:\n${result.violations.map((v) => ` - ${v}`).join("\n")}`,
    );
  }
}
