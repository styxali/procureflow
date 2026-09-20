# Developer Guide: Tenant-Scoped Database Operations

This guide explains how infrastructure adapters and business repositories in ProcureFlow execute tenant-scoped database operations using PostgreSQL Row-Level Security (RLS).

---

## 1. Core Principles

ProcureFlow enforces tenant isolation directly in PostgreSQL via Row-Level Security (RLS) policies on tenant-owned tables (such as `suppliers`).

1. **Defense-in-Depth:** Tenant boundary checks are not merely application WHERE clauses. The PostgreSQL engine actively blocks any row reads, inserts, updates, or deletes where `organization_id` does not match the active tenant context.
2. **Transaction-Local Setting:** Tenant identity is communicated to PostgreSQL via the transaction-local setting:
   ```sql
   SELECT set_config('app.current_organization_id', '<organizationId>', true);
   ```
   The third argument `true` (`is_local = true`) guarantees that the setting is scoped strictly to the current database transaction. When the transaction commits or rolls back, PostgreSQL automatically resets the setting.
3. **No Connection-Pool Leakage:** Because the setting is transaction-local, it cannot leak into subsequent requests that reuse the same physical connection from PgBouncer or the local connection pool.

---

## 2. Using `runInTenantTransaction`

The shared helper `runInTenantTransaction` is exported from `@procureflow/database`.

```typescript
import { runInTenantTransaction } from "@procureflow/database";
```

### Signature
```typescript
export async function runInTenantTransaction<T>(
  client: TenantTransactionClient,
  organizationId: string,
  operation: (tx: Prisma.TransactionClient) => Promise<T>,
  options?: TenantTransactionOptions,
): Promise<T>;
```

### Example: Tenant-Scoped Persistence Operation
```typescript
import { Injectable, Inject } from "@nestjs/common";
import {
  type PrismaClient,
  type Supplier,
  runInTenantTransaction,
} from "@procureflow/database";
import { DATABASE_CLIENT } from "../database/database.tokens.js";

@Injectable()
export class PrismaSupplierRepository {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly prisma: PrismaClient,
  ) {}

  async findByCode(organizationId: string, code: string): Promise<Supplier | null> {
    return await runInTenantTransaction(this.prisma, organizationId, async (tx) => {
      // Queries executed via `tx` run on the exact connection where
      // `app.current_organization_id` was configured.
      return await tx.supplier.findFirst({
        where: { code },
      });
    });
  }

  async createSupplier(
    organizationId: string,
    data: { code: string; name: string },
  ): Promise<Supplier> {
    return await runInTenantTransaction(this.prisma, organizationId, async (tx) => {
      return await tx.supplier.create({
        data: {
          organizationId,
          code: data.code,
          name: data.name,
        },
      });
    });
  }
}
```

---

## 3. Propagation of the Transaction Client (`tx`)

### The Golden Rule
> **ALL queries that touch tenant-owned tables MUST be executed using the transaction client `tx` passed to the `operation` callback.**

### Why Propagation is Essential
1. **Interactive Transactions and Connection Pinning:** Prisma interactive transactions allocate a single dedicated physical connection from the pool for the lifetime of the transaction callback.
2. **Context Scope:** `set_config('app.current_organization_id', ..., true)` affects ONLY that pinned connection.
3. **The Trap:** If you invoke `this.prisma.supplier.findMany()` inside the callback instead of `tx.supplier.findMany()`, Prisma will acquire a *different* connection from the pool. On that second connection, `app.current_organization_id` is NOT set, and PostgreSQL RLS will return zero rows or reject inserts!

```typescript
// ❌ INCORRECT: Using the root prisma instance inside the callback
await runInTenantTransaction(this.prisma, organizationId, async (tx) => {
  return await this.prisma.supplier.findMany(); // FAILS: executes on another connection!
});

// ✅ CORRECT: Using the provided `tx` client
await runInTenantTransaction(this.prisma, organizationId, async (tx) => {
  return await tx.supplier.findMany(); // SUCCEEDS: executes on the context-aware connection
});
```

---

## 4. Multi-Step Workflows Within a Single Tenant Transaction

When a business operation spans multiple repository calls or operations within the same tenant context, pass the `tx` client through to the helper methods:

```typescript
export class OrderService {
  async placeOrder(organizationId: string, dto: CreateOrderDto): Promise<Order> {
    return await runInTenantTransaction(this.prisma, organizationId, async (tx) => {
      const supplier = await this.supplierRepo.findById(tx, dto.supplierId);
      const items = await this.validateItems(tx, dto.items);
      return await this.orderRepo.create(tx, { supplier, items });
    });
  }
}
```

---

## 5. Prohibited Practices

1. **NEVER use session-global `SET`:**
   ```typescript
   // ❌ FORBIDDEN: Modifies connection-level session state permanently!
   await prisma.$executeRawUnsafe(`SET app.current_organization_id = '${orgId}'`);
   ```
2. **NEVER use mutable global request variables for tenant IDs:**
   Do not store tenant context in module-scoped singletons, global variables, or thread-locals without explicit scoping.
3. **NEVER bypass `runInTenantTransaction` on tenant-owned entities:**
   Direct queries on tenant tables from `this.prisma` outside a tenant transaction return zero rows for SELECT and fail on INSERT due to RLS enforcement.
4. **DO NOT apply RLS to `organizations`:**
   `Organization` is the root bootstrap entity. Resolving an organization by slug or ID must occur before a tenant transaction is opened.
