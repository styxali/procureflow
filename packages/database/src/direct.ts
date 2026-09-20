// ==============================================================================
// Direct Migration & Diagnostic Connection Helper
// Direct un-pooled/admin connection to PostgreSQL bypassing PgBouncer.
// ==============================================================================

import pg from "pg";
import { getDatabaseConfigFromEnv } from "./config.js";

const { Pool, Client } = pg;

/**
 * Creates a direct pg.Pool targeting the direct migration path.
 */
export function createDirectPool(
  connectionString?: string,
  options: Partial<pg.PoolConfig> = {},
): pg.Pool {
  const resolvedUrl = connectionString || getDatabaseConfigFromEnv().directDatabaseUrl;
  return new Pool({
    connectionString: resolvedUrl,
    max: options.max ?? 5,
    min: options.min ?? 0,
    connectionTimeoutMillis: options.connectionTimeoutMillis ?? 5000,
    ...options,
  });
}

/**
 * Creates a direct single-client connection targeting the direct migration path.
 */
export function createDirectClient(connectionString?: string): pg.Client {
  const resolvedUrl = connectionString || getDatabaseConfigFromEnv().directDatabaseUrl;
  return new Client({
    connectionString: resolvedUrl,
  });
}
