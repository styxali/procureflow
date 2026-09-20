// ==============================================================================
// DatabaseService
// Encapsulates the single application-wide Prisma/database client lifecycle.
// Owns lazy connection initialization, runtime ping, and graceful shutdown.
// ==============================================================================

import {
  Injectable,
  Inject,
  Optional,
  OnApplicationShutdown,
  OnModuleDestroy,
} from "@nestjs/common";
import { createDatabaseClient, Prisma, type DatabaseClient } from "@procureflow/database";
import { ApiDatabaseConfig, DatabaseConfigError } from "./database.config.js";
import { DATABASE_CONFIG } from "./database.tokens.js";

@Injectable()
export class DatabaseService implements OnApplicationShutdown, OnModuleDestroy {
  private client: DatabaseClient | null = null;

  constructor(
    @Optional()
    @Inject(DATABASE_CONFIG)
    private readonly config?: ApiDatabaseConfig | null,
  ) {}

  /**
   * Returns the single authoritative DatabaseClient instance, creating it lazily.
   * Throws DatabaseConfigError if DATABASE_URL is not configured.
   */
  getClient(): DatabaseClient {
    if (!this.config?.databaseUrl) {
      throw new DatabaseConfigError("DATABASE_URL is not configured");
    }

    if (!this.client) {
      this.client = createDatabaseClient({
        connectionString: this.config.databaseUrl,
      });
    }

    return this.client;
  }

  /**
   * Executes a lightweight SELECT 1 health ping against PostgreSQL.
   */
  async ping(): Promise<void> {
    const client = this.getClient();
    await client.prisma.$queryRaw(Prisma.sql`SELECT 1`);
  }

  /**
   * Gracefully shuts down Prisma and the connection pool.
   */
  async close(): Promise<void> {
    if (this.client) {
      const activeClient = this.client;
      this.client = null;
      await activeClient.close();
    }
  }

  async onApplicationShutdown(): Promise<void> {
    await this.close();
  }

  async onModuleDestroy(): Promise<void> {
    await this.close();
  }
}
