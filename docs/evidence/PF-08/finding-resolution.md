# PF-08 Finding Resolutions

## Summary of Remediations

### Resolution 1: Dynamic Migration Discovery in Smoke Test
- **File:** `scripts/api/smoke-compiled.mjs`
- **Action:** Replaced single hardcoded migration read with dynamic directory traversal of `packages/database/prisma/migrations/`.
- **Implementation:**
  ```javascript
  const migrationsDir = path.resolve(repoRoot, "packages/database/prisma/migrations");
  const migrationDirs = fs
    .readdirSync(migrationsDir, { withFileTypes: true })
    .filter((dirent) => dirent.isDirectory())
    .map((dirent) => dirent.name)
    .sort();

  for (const dir of migrationDirs) {
    const migrationSqlPath = path.join(migrationsDir, dir, "migration.sql");
    if (fs.existsSync(migrationSqlPath)) {
      const migrationSql = fs.readFileSync(migrationSqlPath, "utf8");
      await adminClient.query(migrationSql);
    }
  }
  ```
- **Validation:** Both migrations (`20260919000000_init_organizations` and `20260920000000_add_suppliers_rls`) are executed in order during smoke testing.

### Resolution 2: System Catalog Verification of Runtime Identity
- **File:** `scripts/api/smoke-compiled.mjs`
- **Action:** Added active connection query against `pg_stat_activity` and attribute query against `pg_roles` using the administrative test connection.
- **Validation:** Proves that active backend processes have `usename = 'procureflow_app'` and `rolsuper = false`, `rolbypassrls = false`.

### Resolution 3: Empty-String Tolerance in Setting Reset Proof
- **File:** `packages/database/test/supplier-rls.e2e-spec.ts`
- **Action:** Updated the post-commit raw setting check to assert:
  ```typescript
  expect(rawSetting[0]?.setting === "" || rawSetting[0]?.setting === null).toBe(true);
  ```
- **Validation:** Confirmed that `NULLIF("", "")` renders `NULL` in the RLS policy, guaranteeing that uncontexted queries return 0 rows.

### Resolution 4: Foreign Key Delete Semantics Restricted
- **Files:** `packages/database/prisma/schema.prisma`, `packages/database/prisma/migrations/20260920000000_add_suppliers_rls/migration.sql`, `packages/database/test/supplier-rls.e2e-spec.ts`
- **Action:** Updated foreign key relation from `onDelete: Cascade` to `onDelete: Restrict, onUpdate: Cascade` in schema, and `ON DELETE RESTRICT ON UPDATE CASCADE` in the migration SQL.
- **Validation:** Added dedicated Section I in `supplier-rls.e2e-spec.ts` proving:
  1. Prisma `organization.delete` fails with error code `P2003`.
  2. Native PostgreSQL `DELETE FROM organizations` fails with SQLSTATE `23001` (`restrict_violation`) targeting `suppliers_organization_id_fkey`.
  3. The Supplier row remains completely intact after the rejected organization delete.
  4. The Organization row remains intact.
