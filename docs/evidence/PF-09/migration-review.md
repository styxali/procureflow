# PF-09 Migration Review

## Migration: `20260921000000_add_users_memberships`

### File Path
`packages/database/prisma/migrations/20260921000000_add_users_memberships/migration.sql`

### Review Checklist

1. **Additive Schema:**
   - Adds `users` table, `OrganizationRole` enum, and `organization_memberships` table.
   - Zero destructive alterations to existing tables (`organizations`, `suppliers`).
   - Zero breaking changes to existing organization rows; no backfill required.

2. **Role Boundaries & Security:**
   - Wrapped in `SET ROLE procureflow_owner;` ... `RESET ROLE;`.
   - Executed by `procureflow_migrator`.
   - Tables owned by `procureflow_owner`.
   - Explicit `GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "users", "organization_memberships" TO procureflow_app;`.

3. **Row-Level Security Enforcement:**
   - `ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;`
   - `ALTER TABLE "users" FORCE ROW LEVEL SECURITY;`
   - `ALTER TABLE "organization_memberships" ENABLE ROW LEVEL SECURITY;`
   - `ALTER TABLE "organization_memberships" FORCE ROW LEVEL SECURITY;`
   - Policies applied strictly to `procureflow_app`.
   - Helper function `can_insert_membership` created as `SECURITY DEFINER` with fixed `search_path = public` to enforce that runtime identity cannot arbitrarily grant memberships to third-party organizations.

4. **Foreign Keys & Deletion Constraints:**
   - `organization_memberships_organization_id_fkey`: `ON DELETE RESTRICT ON UPDATE CASCADE`.
   - `organization_memberships_user_id_fkey`: `ON DELETE RESTRICT ON UPDATE CASCADE`.
   - Prevents silent cascade deletion of tenant business identity and audit trails.

5. **Timestamp Triggers:**
   - `set_users_updated_at` and `set_organization_memberships_updated_at` triggers installed.
   - Trigger functions owned by `procureflow_owner`.
   - Preserves database-owned timestamp invariant (no Prisma `@updatedAt`).

6. **Indexes & Uniqueness:**
   - Unique index on `users("auth_issuer", "auth_subject")`.
   - Unique index on `organization_memberships("organization_id", "user_id")`.
   - Foreign key indexes on `organization_memberships("organization_id")` and `organization_memberships("user_id")`.
