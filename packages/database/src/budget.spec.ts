import {
  assertConnectionBudgetValid,
  DEFAULT_BUDGET_SETTINGS,
  validateConnectionBudget,
} from "./budget.js";

describe("Connection Budget Contract", () => {
  it("validates the default baseline dual-budget settings as coherent and safe", () => {
    const result = validateConnectionBudget(DEFAULT_BUDGET_SETTINGS);

    expect(result.isValid).toBe(true);
    expect(result.violations).toHaveLength(0);

    // Client Admission Budget checks
    expect(result.clientBudget.applicationInstances).toBe(2);
    expect(result.clientBudget.applicationPoolMax).toBe(10);
    expect(result.clientBudget.applicationClientConnections).toBe(20);
    expect(result.clientBudget.totalClientAdmissionRequired).toBe(40);
    expect(result.clientBudget.pgbouncerMaxClientConn).toBe(100);
    expect(result.clientBudget.clientCapacitySurplus).toBe(60);

    // PostgreSQL Backend Slot Budget checks
    expect(result.backendBudget.postgresMaxConnections).toBe(60);
    expect(result.backendBudget.superuserReservedConnections).toBe(3);
    expect(result.backendBudget.reservedConnections).toBe(2);
    expect(result.backendBudget.regularPostgresSlots).toBe(55);
    expect(result.backendBudget.serverPoolCount).toBe(1);
    expect(result.backendBudget.sumPgBouncerServerConnections).toBe(20); // 15 pool + 5 reserve
    expect(result.backendBudget.migratorDirectConnections).toBe(5);
    expect(result.backendBudget.operationalDirectConnections).toBe(5);
    expect(result.backendBudget.backendSafetyHeadroom).toBe(10);
    expect(result.backendBudget.totalBackendDemanded).toBe(40);
    expect(result.backendBudget.backendSlotsSurplus).toBe(15);
  });

  it("proves increasing application instance count consumes PgBouncer CLIENT capacity without multiplying PostgreSQL backend slots", () => {
    const baseline = validateConnectionBudget({ applicationInstances: 2 });
    const scaled = validateConnectionBudget({ applicationInstances: 6 });

    expect(baseline.isValid).toBe(true);
    expect(scaled.isValid).toBe(true);

    // Client capacity consumption increases from 20 to 60
    expect(baseline.clientBudget.applicationClientConnections).toBe(20);
    expect(scaled.clientBudget.applicationClientConnections).toBe(60);
    expect(scaled.clientBudget.totalClientAdmissionRequired).toBe(80); // 60 + 10 op + 10 headroom <= 100
    expect(scaled.clientBudget.clientCapacitySurplus).toBe(20);

    // PostgreSQL backend slots remain strictly identical (20 PgBouncer server slots for single database/user pool)
    expect(scaled.backendBudget.sumPgBouncerServerConnections).toBe(
      baseline.backendBudget.sumPgBouncerServerConnections,
    );
    expect(scaled.backendBudget.totalBackendDemanded).toBe(
      baseline.backendBudget.totalBackendDemanded,
    );
  });

  it("fails closed when client-admission capacity is exceeded", () => {
    // 12 instances * 10 pool = 120 client connections > 100 max_client_conn
    const result = validateConnectionBudget({
      applicationInstances: 12,
      applicationPoolMax: 10,
      pgbouncerMaxClientConn: 100,
    });

    expect(result.isValid).toBe(false);
    expect(result.violations).toEqual(
      expect.arrayContaining([expect.stringContaining("Client admission capacity exceeded")]),
    );
  });

  it("proves increasing PgBouncer server pool size consumes PostgreSQL backend capacity", () => {
    const baseline = validateConnectionBudget();
    const expandedServerPool = validateConnectionBudget({
      serverPools: [
        {
          database: "procureflow",
          user: "procureflow_app",
          poolSize: 25, // increased from 15
          reservePoolSize: 5,
        },
      ],
    });

    expect(expandedServerPool.isValid).toBe(true);
    expect(expandedServerPool.backendBudget.sumPgBouncerServerConnections).toBe(30); // was 20
    expect(expandedServerPool.backendBudget.totalBackendDemanded).toBe(50); // was 40
    expect(expandedServerPool.backendBudget.backendSlotsSurplus).toBe(5); // reduced from 15
    // Client budget unchanged
    expect(expandedServerPool.clientBudget.applicationClientConnections).toBe(
      baseline.clientBudget.applicationClientConnections,
    );
  });

  it("proves reserve_pool_size consumes potential PostgreSQL backend capacity", () => {
    const withoutReserve = validateConnectionBudget({
      serverPools: [
        {
          database: "procureflow",
          user: "procureflow_app",
          poolSize: 15,
          reservePoolSize: 0,
        },
      ],
    });
    const withLargeReserve = validateConnectionBudget({
      serverPools: [
        {
          database: "procureflow",
          user: "procureflow_app",
          poolSize: 15,
          reservePoolSize: 15,
        },
      ],
    });

    expect(withoutReserve.backendBudget.sumPgBouncerServerConnections).toBe(15);
    expect(withLargeReserve.backendBudget.sumPgBouncerServerConnections).toBe(30);
    expect(withLargeReserve.backendBudget.totalBackendDemanded).toBe(
      withoutReserve.backendBudget.totalBackendDemanded + 15,
    );
  });

  it("proves min_pool_size is an idle floor within pool_size and is NOT double-counted", () => {
    const smallMin = validateConnectionBudget({
      serverPools: [
        {
          database: "procureflow",
          user: "procureflow_app",
          poolSize: 15,
          reservePoolSize: 5,
          minPoolSize: 2,
        },
      ],
    });
    const highMin = validateConnectionBudget({
      serverPools: [
        {
          database: "procureflow",
          user: "procureflow_app",
          poolSize: 15,
          reservePoolSize: 5,
          minPoolSize: 12,
        },
      ],
    });

    // Both smallMin and highMin produce exactly 20 PgBouncer server connections (15 + 5)
    expect(smallMin.backendBudget.sumPgBouncerServerConnections).toBe(20);
    expect(highMin.backendBudget.sumPgBouncerServerConnections).toBe(20);
    expect(smallMin.backendBudget.totalBackendDemanded).toBe(
      highMin.backendBudget.totalBackendDemanded,
    );
  });

  it("fails validation if min_pool_size exceeds pool_size", () => {
    const result = validateConnectionBudget({
      serverPools: [
        {
          database: "procureflow",
          user: "procureflow_app",
          poolSize: 15,
          reservePoolSize: 5,
          minPoolSize: 20, // invalid: min_pool_size cannot exceed pool_size
        },
      ],
    });

    expect(result.isValid).toBe(false);
    expect(result.violations).toContain(
      "Server pool (procureflow/procureflow_app) minPoolSize (20) cannot exceed poolSize (15)",
    );
  });

  it("proves PostgreSQL reserved slots reduce regular backend capacity", () => {
    const standard = validateConnectionBudget({
      postgresMaxConnections: 60,
      superuserReservedConnections: 3,
      reservedConnections: 2,
    });
    const highReserved = validateConnectionBudget({
      postgresMaxConnections: 60,
      superuserReservedConnections: 10,
      reservedConnections: 10,
    });

    expect(standard.backendBudget.regularPostgresSlots).toBe(55);
    expect(highReserved.backendBudget.regularPostgresSlots).toBe(40);
    expect(highReserved.backendBudget.backendSlotsSurplus).toBe(0); // 40 slots - 40 demanded = 0
  });

  it("proves adding distinct database/user pools increases potential backend slot consumption", () => {
    const singlePool = validateConnectionBudget();
    const dualPool = validateConnectionBudget({
      serverPools: [
        {
          database: "procureflow",
          user: "procureflow_app",
          poolSize: 15,
          reservePoolSize: 5,
        },
        {
          database: "procureflow_analytics",
          user: "procureflow_reader",
          poolSize: 10,
          reservePoolSize: 2,
        },
      ],
    });

    expect(dualPool.isValid).toBe(true);
    expect(dualPool.backendBudget.serverPoolCount).toBe(2);
    // Pool 1: 15 + 5 = 20. Pool 2: 10 + 2 = 12. Sum = 32.
    expect(dualPool.backendBudget.sumPgBouncerServerConnections).toBe(32);
    expect(dualPool.backendBudget.totalBackendDemanded).toBe(
      singlePool.backendBudget.totalBackendDemanded + 12,
    );
  });

  it("fails closed when an impossible PgBouncer server / backend configuration is supplied", () => {
    const result = validateConnectionBudget({
      postgresMaxConnections: 35,
      superuserReservedConnections: 3,
      reservedConnections: 2, // regular slots = 30
      migratorDirectConnections: 5,
      operationalDirectConnections: 5,
      backendSafetyHeadroom: 10,
      serverPools: [
        {
          database: "procureflow",
          user: "procureflow_app",
          poolSize: 20,
          reservePoolSize: 5, // server max = 25 -> total demanded = 25 + 5 + 5 + 10 = 45 > 30
        },
      ],
    });

    expect(result.isValid).toBe(false);
    expect(result.violations).toEqual(
      expect.arrayContaining([
        expect.stringContaining("PostgreSQL backend capacity exceeded: required slots (45"),
      ]),
    );
  });

  it("fails validation when negative values or empty server pools are provided", () => {
    const result = validateConnectionBudget({
      applicationInstances: 0,
      applicationPoolMax: -1,
      operationalPgBouncerClients: -1,
      clientSafetyHeadroom: -1,
      pgbouncerMaxClientConn: 0,
      postgresMaxConnections: 0,
      superuserReservedConnections: -1,
      reservedConnections: -1,
      migratorDirectConnections: -1,
      operationalDirectConnections: -1,
      backendSafetyHeadroom: -1,
      serverPools: [],
    });

    expect(result.isValid).toBe(false);
    expect(result.violations.length).toBeGreaterThan(5);

    const poolNegativeResult = validateConnectionBudget({
      serverPools: [
        {
          database: "procureflow",
          user: "procureflow_app",
          poolSize: 0,
          reservePoolSize: -1,
          minPoolSize: -1,
        },
      ],
    });
    expect(poolNegativeResult.isValid).toBe(false);
    expect(poolNegativeResult.violations).toContain(
      "Server pool (procureflow/procureflow_app) poolSize must be positive",
    );
    expect(poolNegativeResult.violations).toContain(
      "Server pool (procureflow/procureflow_app) reservePoolSize cannot be negative",
    );
    expect(poolNegativeResult.violations).toContain(
      "Server pool (procureflow/procureflow_app) minPoolSize cannot be negative",
    );

    const slotsExhaustedResult = validateConnectionBudget({
      postgresMaxConnections: 10,
      superuserReservedConnections: 6,
      reservedConnections: 5,
    });
    expect(slotsExhaustedResult.isValid).toBe(false);
    expect(slotsExhaustedResult.violations).toContain(
      "Reserved slots (6 superuser + 5 reserved) consume all postgresMaxConnections (10)",
    );
  });

  it("fails closed when PgBouncer server pool ceiling violates connection multiplexing", () => {
    const result = validateConnectionBudget({
      pgbouncerMaxClientConn: 25,
      serverPools: [
        {
          database: "procureflow",
          user: "procureflow_app",
          poolSize: 20,
          reservePoolSize: 10, // ceiling = 30 > 25
        },
      ],
    });

    expect(result.isValid).toBe(false);
    expect(result.violations).toContain(
      "PgBouncer multiplexing violated: server pool ceiling (30) must be strictly less than client admission limit (25)",
    );
  });

  it("assertConnectionBudgetValid succeeds on default settings and throws on violations", () => {
    expect(() => assertConnectionBudgetValid()).not.toThrow();

    expect(() =>
      assertConnectionBudgetValid({
        applicationInstances: 20, // 20 * 10 = 200 > 100
      }),
    ).toThrow("Connection budget contract violated");
  });
});
