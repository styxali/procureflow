# PF-08 Engineering & Security Review Findings

A comprehensive engineering and security review was performed across the codebase to falsify design invariants:

### Finding 1: Single-Migration Hardcoding in Smoke Test
- **Severity:** Medium
- **Area:** `scripts/api/smoke-compiled.mjs`
- **Issue:** The smoke test runner previously read only `20260919000000_init_organizations/migration.sql` directly by hardcoded file path. Adding new migrations meant they would not be executed during compiled process smoke validation.
- **Risk:** New tables, triggers, and RLS policies would be absent during smoke verification, creating false negatives or failing to catch runtime incompatibilities.
- **Status:** Resolved in PF-08.

### Finding 2: Lack of Explicit Runtime Identity Verification in Smoke Test
- **Severity:** Medium
- **Area:** `scripts/api/smoke-compiled.mjs`
- **Issue:** While `DATABASE_URL` was passed with `procureflow_app`, the smoke test did not query PostgreSQL system catalogs to prove that the application actively established connections under that role and that the role held restricted attributes.
- **Risk:** Silent configuration regression where the API inadvertently ran as superuser or migration owner would pass undetected.
- **Status:** Resolved in PF-08.

### Finding 3: PostgreSQL Custom Setting Reset Value Nuance
- **Severity:** Low (Diagnostic/Test nuance)
- **Area:** Connection pool leakage testing in `packages/database/test/supplier-rls.e2e-spec.ts`
- **Issue:** PostgreSQL resets transaction-local custom GUC parameters to empty string `""` upon commit rather than SQL `NULL`. An initial strict equality test expecting `toBeNull()` failed.
- **Verification:** Verified that the RLS policy expression `NULLIF(current_setting('app.current_organization_id', true), '')` converts `""` to `NULL`, which evaluates to `unknown/false` in boolean logic, thereby correctly blocking uncontexted queries.
- **Status:** Resolved in PF-08 test assertion.

### Finding 4: Inadvertent API Endpoint Exposure
- **Severity:** High
- **Area:** `apps/api`
- **Verification:** Confirmed that NO supplier HTTP routes, controllers, services, or DTOs were introduced in `apps/api`. Tenant isolation is established at the database layer only; HTTP exposure is deferred to authentication/membership milestones.
- **Status:** Invariant satisfied.

### Finding 5: Organization to Supplier Cascade Deletion Semantics
- **Severity:** High (Data Loss Risk)
- **Area:** `packages/database/prisma/schema.prisma` and migration `20260920000000_add_suppliers_rls`
- **Issue:** Initial implementation specified `onDelete: Cascade` (`ON DELETE CASCADE`), which would silently wipe all tenant-owned supplier business records upon an organization deletion.
- **Risk:** PF-08 has not defined organization deletion or offboarding lifecycle semantics. Silent cascading deletion risks catastrophic data loss for tenant business data.
- **Resolution:** Corrected foreign key delete action to canonical `onDelete: Restrict` (`ON DELETE RESTRICT`) and `onUpdate: Cascade` (`ON UPDATE CASCADE`), and added explicit integration proof that organization deletion fails while suppliers exist, leaving data intact.
- **Status:** Resolved in PF-08 final correction.
