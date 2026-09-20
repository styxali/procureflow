// ==============================================================================
// Runtime Database Client Factory
// Configures PrismaClient with @prisma/adapter-pg over a bounded pg.Pool.
// ==============================================================================

import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import { getDatabaseConfigFromEnv } from "./config.js";
import { PrismaClient } from "./generated/prisma/client.js";

const { Pool } = pg;

export interface DatabaseClientOptions {
  readonly connectionString?: string;
  readonly poolConfig?: Partial<pg.PoolConfig>;
  readonly schema?: string;
}

export interface DatabaseClient {
  readonly prisma: PrismaClient;
  readonly pool: pg.Pool;
  close(): Promise<void>;
}

/**
 * Creates an authoritative runtime database client wired through @prisma/adapter-pg.
 * Does not use a hidden global singleton; returns explicit lifecycle disposal.
 */
export function createDatabaseClient(options: DatabaseClientOptions = {}): DatabaseClient {
  const envConfig = getDatabaseConfigFromEnv();
  const connectionString = options.connectionString || envConfig.databaseUrl;

  const pool = new Pool({
    connectionString,
    max: options.poolConfig?.max ?? envConfig.pool.max,
    min: options.poolConfig?.min ?? envConfig.pool.min,
    connectionTimeoutMillis:
      options.poolConfig?.connectionTimeoutMillis ?? envConfig.pool.connectionTimeoutMillis,
    idleTimeoutMillis: options.poolConfig?.idleTimeoutMillis ?? envConfig.pool.idleTimeoutMillis,
    maxLifetimeSeconds: options.poolConfig?.maxLifetimeSeconds ?? envConfig.pool.maxLifetimeSeconds,
    ...options.poolConfig,
  });

  const adapter = new PrismaPg(pool, options.schema ? { schema: options.schema } : undefined);

  const prisma = new PrismaClient({ adapter });

  return {
    prisma,
    pool,
    async close(): Promise<void> {
      await prisma.$disconnect();
      await pool.end();
    },
  };
}
