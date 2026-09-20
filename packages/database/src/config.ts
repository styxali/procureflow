// ==============================================================================
// Database Configuration & Environment Resolution
// Safe variable parsing, bounded pool defaults, and credential redaction.
// ==============================================================================

export interface DatabasePoolConfig {
  readonly max: number;
  readonly min: number;
  readonly connectionTimeoutMillis: number;
  readonly idleTimeoutMillis: number;
  readonly maxLifetimeSeconds: number;
}

export interface DatabaseConfig {
  readonly databaseUrl: string;
  readonly directDatabaseUrl: string;
  readonly pool: DatabasePoolConfig;
}

export const DEFAULT_DEV_DATABASE_URL =
  "postgresql://procureflow_app:procureflow_app_pass@127.0.0.1:64320/procureflow";

export const DEFAULT_DEV_DIRECT_DATABASE_URL =
  "postgresql://procureflow_migrator:procureflow_migrator_pass@127.0.0.1:54320/procureflow";

export const DEFAULT_POOL_CONFIG: DatabasePoolConfig = {
  max: 10,
  min: 0,
  connectionTimeoutMillis: 3000,
  idleTimeoutMillis: 10000,
  maxLifetimeSeconds: 300,
};

/**
 * Safely redacts user passwords from PostgreSQL connection URLs for logs and diagnostics.
 */
export function redactDatabaseUrl(rawUrl: string): string {
  if (!rawUrl || typeof rawUrl !== "string") {
    return "[EMPTY_OR_INVALID_URL]";
  }
  try {
    const parsed = new URL(rawUrl);
    if (parsed.password) {
      parsed.password = "REDACTED";
    }
    return parsed.toString();
  } catch {
    // Fallback regex if URL constructor fails on unconventional formats
    return rawUrl.replace(/:([^/@:]+)@/, ":REDACTED@");
  }
}

/**
 * Resolves database configuration from process environment with fail-safe local defaults.
 */
export function getDatabaseConfigFromEnv(
  env: Record<string, string | undefined> = process.env,
): DatabaseConfig {
  const databaseUrl = env["DATABASE_URL"] || DEFAULT_DEV_DATABASE_URL;
  const directDatabaseUrl = env["DIRECT_DATABASE_URL"] || DEFAULT_DEV_DIRECT_DATABASE_URL;

  const max = Number(env["DATABASE_POOL_MAX"]) || DEFAULT_POOL_CONFIG.max;
  const min =
    env["DATABASE_POOL_MIN"] !== undefined
      ? Number(env["DATABASE_POOL_MIN"])
      : DEFAULT_POOL_CONFIG.min;
  const connectionTimeoutMillis =
    Number(env["DATABASE_POOL_CONNECTION_TIMEOUT_MS"]) ||
    DEFAULT_POOL_CONFIG.connectionTimeoutMillis;
  const idleTimeoutMillis =
    Number(env["DATABASE_POOL_IDLE_TIMEOUT_MS"]) || DEFAULT_POOL_CONFIG.idleTimeoutMillis;
  const maxLifetimeSeconds =
    Number(env["DATABASE_POOL_MAX_LIFETIME_SECONDS"]) || DEFAULT_POOL_CONFIG.maxLifetimeSeconds;

  return {
    databaseUrl,
    directDatabaseUrl,
    pool: {
      max,
      min,
      connectionTimeoutMillis,
      idleTimeoutMillis,
      maxLifetimeSeconds,
    },
  };
}
