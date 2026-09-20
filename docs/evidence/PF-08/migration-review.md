# PF-08 Migration Review

## Migration: `20260920000000_add_suppliers_rls`

### File Path
`packages/database/prisma/migrations/20260920000000_add_suppliers_rls/migration.sql`

### Review Checklist

1. **Additive Schema:**
   - Adds `suppliers` table.
   - Zero modifications to existing tables (`organizations`).
   - Zero existing supplier rows; no backfill required.

2. **Role Boundaries:**
   - Wrapped in `SET ROLE procureflow_owner;` ... `RESET ROLE;`.
   - Executed by `procureflow_migrator`.
   - Table `suppliers` owned by `procureflow_owner`.
   - Explicit `GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "suppliers" TO procureflow_app;`.

3. **Row-Level Security Enforcement:**
   - `ALTER TABLE "suppliers" ENABLE ROW LEVEL SECURITY;`
   - `ALTER TABLE "suppliers" FORCE ROW LEVEL SECURITY;`
   - Policy targeted strictly `TO procureflow_app`.
   - Both `USING` and `WITH CHECK` clauses present.
   - Expression: `"organization_id" = NULLIF(current_setting('app.current_organization_id', true), '')::UUID`.

4. **Foreign Keys & Constraints:**
   - `suppliers_pkey`: PRIMARY KEY (`id`)
   - `suppliers_organization_id_idx`: INDEX on foreign key `organization_id` for join and filter efficiency.
   - `suppliers_organization_id_code_key`: UNIQUE INDEX on `("organization_id", "code")`.
   - `suppliers_organization_id_fkey`: FOREIGN KEY to `organizations(id)` with `ON DELETE RESTRICT ON UPDATE CASCADE`. Prevents silent cascade deletion of tenant business data when organization lifecycle semantics have not yet been defined.

5. **Timestamp Trigger:**
   - `update_suppliers_updated_at()` trigger function and `set_suppliers_updated_at` BEFORE UPDATE trigger.
   - Owned by `procureflow_owner`.
   - Follows established repository trigger authority convention.

6. **Forward-Fix & Compatibility:**
   - Backward compatible with existing PF-05/PF-07 organization data.
   - Future schema updates to `suppliers` can be applied additively through standard migration workflows.
