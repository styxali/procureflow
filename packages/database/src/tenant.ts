// ==============================================================================
// Tenant Transaction Isolation Helper
// Enforces tenant context within a single PostgreSQL transaction via set_config.
// ==============================================================================

import { Prisma, type PrismaClient } from "./generated/prisma/client.js";

export type TenantTransactionClient = PrismaClient | { readonly prisma: PrismaClient };

export type TenantTransactionOperation<T> = (tx: Prisma.TransactionClient) => Promise<T>;

export interface TenantTransactionOptions {
  readonly maxWait?: number;
  readonly timeout?: number;
  readonly isolationLevel?: Prisma.TransactionIsolationLevel;
}

/**
 * Executes a callback within a tenant-scoped PostgreSQL interactive transaction.
 *
 * Sets the transaction-local PostgreSQL setting `app.current_organization_id`
 * using parameterized SQL with `is_local = true`. This ensures:
 * 1. The setting is local to the current transaction only.
 * 2. It does not survive commit, rollback, or pooled connection reuse.
 * 3. The provided operation receives and must use the transaction client (`tx`).
 */
export async function runInTenantTransaction<T>(
  client: TenantTransactionClient,
  organizationId: string,
  operation: TenantTransactionOperation<T>,
  options?: TenantTransactionOptions,
): Promise<T> {
  if (!client) {
    throw new Error("Database client must be provided");
  }

  if (typeof organizationId !== "string" || organizationId.trim().length === 0) {
    throw new Error("organizationId must be a non-empty string");
  }

  if (typeof operation !== "function") {
    throw new Error("Tenant transaction operation must be a function");
  }

  const prisma: PrismaClient = "prisma" in client ? client.prisma : client;

  return await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    await tx.$queryRaw(
      Prisma.sql`SELECT set_config('app.current_organization_id', ${organizationId.trim()}, true)`,
    );
    return await operation(tx);
  }, options);
}
