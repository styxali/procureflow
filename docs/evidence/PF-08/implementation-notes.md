# PF-08 Implementation Notes

## Architecture & Design Decisions

### 1. Database Roles Preservation
The existing PF-05/PF-06 role model in `infra/postgres/init/01-init-roles-and-db.sh` was preserved and extended without introducing parallel roles:
- `procureflow_owner`: NOLOGIN schema/object owner.
- `procureflow_migrator`: LOGIN role granted `procureflow_owner` to apply migrations.
- `procureflow_app`: LOGIN role used exclusively by the runtime application (`NOSUPERUSER`, `NOCREATEDB`, `NOCREATEROLE`, `NOBYPASSRLS`).

### 2. Additive Supplier Schema
- Table: `suppliers`
- Fields:
  - `id`: UUID NOT NULL DEFAULT uuidv7(), primary key.
  - `organization_id`: UUID NOT NULL, foreign key to `organizations(id)` ON DELETE RESTRICT ON UPDATE CASCADE.
  - `code`: VARCHAR(63) NOT NULL.
  - `name`: VARCHAR(200) NOT NULL.
  - `created_at`: TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP.
  - `updated_at`: TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP.
- Constraints & Indexes:
  - `suppliers_pkey`: PRIMARY KEY (`id`)
  - `suppliers_organization_id_idx`: INDEX (`organization_id`)
  - `suppliers_organization_id_code_key`: UNIQUE INDEX (`organization_id`, `code`)
  - `suppliers_organization_id_fkey`: FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`)
- Triggers:
  - `set_suppliers_updated_at`: BEFORE UPDATE trigger invoking `update_suppliers_updated_at()` trigger function.

### 3. PostgreSQL Row-Level Security Policy
- `ALTER TABLE "suppliers" ENABLE ROW LEVEL SECURITY;`
- `ALTER TABLE "suppliers" FORCE ROW LEVEL SECURITY;`
- Policy definition:
  ```sql
  CREATE POLICY "tenant_isolation_policy" ON "suppliers"
      FOR ALL
      TO procureflow_app
      USING (
          "organization_id" = NULLIF(current_setting('app.current_organization_id', true), '')::UUID
      )
      WITH CHECK (
          "organization_id" = NULLIF(current_setting('app.current_organization_id', true), '')::UUID
      );
  ```

### 4. Tenant Transaction Helper
Located in `packages/database/src/tenant.ts` and re-exported from `@procureflow/database`:
```typescript
export async function runInTenantTransaction<T>(
  client: TenantTransactionClient,
  organizationId: string,
  operation: (tx: Prisma.TransactionClient) => Promise<T>,
  options?: TenantTransactionOptions,
): Promise<T>
```
- Validates `organizationId` is a non-empty string.
- Executes within Prisma interactive transaction (`client.$transaction`).
- Uses parameterized `tx.$queryRaw(Prisma.sql`SELECT set_config('app.current_organization_id', ${organizationId.trim()}, true)`)`.
- `is_local = true` ensures the setting is scoped strictly to the transaction.
- Operation receives and uses `tx` directly on that pinned connection.

### 5. Compiled Process Smoke Enhancement
`scripts/api/smoke-compiled.mjs` was updated to:
1. Dynamically read and apply all migration files from `packages/database/prisma/migrations/` in sorted alphanumeric order.
2. Verify via `pg_stat_activity` that the running API process is actively connected under `procureflow_app`.
3. Verify via `pg_roles` that `procureflow_app` is restricted (`rolsuper = false`, `rolbypassrls = false`).
