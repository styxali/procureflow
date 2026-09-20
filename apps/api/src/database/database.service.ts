// ==============================================================================
// DatabaseService
// Encapsulates the single application-wide Prisma/database client lifecycle.
// Injects DATABASE_CLIENT and owns SELECT 1 ping and graceful shutdown.
// ==============================================================================

import { Injectable, Inject, OnApplicationShutdown, OnModuleDestroy } from "@nestjs/common";
import { Prisma, type PrismaClient } from "@procureflow/database";
import { DATABASE_CLIENT } from "./database.tokens.js";

@Injectable()
export class DatabaseService implements OnApplicationShutdown, OnModuleDestroy {
  private isClosed = false;

  constructor(
    @Inject(DATABASE_CLIENT)
    private readonly prisma: PrismaClient,
  ) {}

  /**
   * Returns the single application-wide PrismaClient instance.
   */
  getClient(): PrismaClient {
    return this.prisma;
  }

  /**
   * Executes a lightweight SELECT 1 health ping against PostgreSQL.
   */
  async ping(): Promise<void> {
    await this.prisma.$queryRaw(Prisma.sql`SELECT 1`);
  }

  /**
   * Gracefully shuts down Prisma and the underlying connection pool.
   * Safe to invoke multiple times across application shutdown hooks.
   */
  async close(): Promise<void> {
    if (this.isClosed) {
      return;
    }
    this.isClosed = true;
    await this.prisma.$disconnect();
  }

  async onApplicationShutdown(): Promise<void> {
    await this.close();
  }

  async onModuleDestroy(): Promise<void> {
    await this.close();
  }
}
