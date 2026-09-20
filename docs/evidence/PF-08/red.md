# PF-08 RED State: Unmigrated State & Initial Failures

Prior to applying the PF-08 migration and implementing `runInTenantTransaction`:

1. **Schema & Model Absence:**
   - The `Supplier` model was absent from `packages/database/prisma/schema.prisma`.
   - The `suppliers` table did not exist in PostgreSQL. Direct query `SELECT * FROM suppliers;` failed with SQLSTATE `42P01` (`relation "suppliers" does not exist`).

2. **Tenant Isolation Absence:**
   - No mechanism existed to set transaction-local `app.current_organization_id`.
   - No RLS policy existed in `pg_policies`.

3. **TDD Observation During Development:**
   - In initial E2E test execution of `packages/database/test/supplier-rls.e2e-spec.ts`:
     - Test assertion `expect(rawSetting[0]?.setting).toBeNull()` failed because PostgreSQL resets transaction-local custom variables to empty string `""` upon commit.
     - Confirmed that `NULLIF(current_setting('app.current_organization_id', true), '')` in the RLS policy correctly evaluated `""` to `NULL`, successfully returning zero rows on uncontexted SELECT queries and blocking cross-request pool leakage.
     - Test assertion was updated to verify `rawSetting[0]?.setting === "" || rawSetting[0]?.setting === null`.
