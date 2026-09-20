# PF-08 Test Results

## 1. Unit & Module Tests (`@procureflow/database`)
- Command: `pnpm --filter @procureflow/database test:unit`
- Result: 6 passed test suites, 29 passed tests.
  - `tenant.spec.ts` (runInTenantTransaction input validation, transaction execution, client unwrapping).
  - `budget.spec.ts`, `client.spec.ts`, `config.spec.ts`, `direct.spec.ts`, `index.spec.ts`.

## 2. RLS & Tenant Isolation E2E Suite (`supplier-rls.e2e-spec.ts`)
- Command: `pnpm --filter @procureflow/database exec jest test/supplier-rls.e2e-spec.ts --runInBand`
- Result: 1 passed suite, 19 passed tests:
  - Role metadata: `procureflow_app` is not superuser, has `NOBYPASSRLS`, does not own `suppliers`.
  - Policy metadata: `relrowsecurity = true`, `relforcerowsecurity = true`, policy exists for `procureflow_app` with `USING` and `WITH CHECK`.
  - Missing context: direct SELECT returns 0 rows; direct INSERT rejected.
  - Tenant A / B reads: A sees A only; B sees B only.
  - Cross-tenant writes: cannot insert B from A; cannot update B from A; cannot delete B from A.
  - Scoped uniqueness: duplicate codes across tenants allowed; duplicate within tenant rejected with `P2002`.
  - Pool leakage: pool with `max: 1` proves context clears on commit and uncontexted work sees 0 rows.
  - Concurrent transactions: interleaved execution maintains strict tenant isolation without crossing.
  - FK delete semantics: Organization deletion rejected via `ON DELETE RESTRICT` (SQLSTATE `23001` / Prisma `P2003`), Supplier and Organization remain intact.
  - Database-owned contracts: generated Supplier IDs are PostgreSQL-native UUIDv7, code/name bounds remain strictly 63/200, and `updated_at` advances via database trigger on update without Prisma `@updatedAt`.

## 3. Full Database Integration Suite with Coverage
- Command: `pnpm --filter @procureflow/database test:coverage`
- Result: 13 passed suites, 64 passed tests.
- Code Coverage:
  - `src/tenant.ts`: 100% Statements, 100% Branches, 100% Functions, 100% Lines.
  - Overall `@procureflow/database`: 100% Statements, 100% Branches, 100% Functions, 100% Lines.

## 4. API Regression Suite (`@procureflow/api`)
- Command: `pnpm --filter @procureflow/api test`
- Result: 14 passed suites, 79 passed tests.
- All existing health and organization creation tests pass without regression.

## 5. Compiled Process Smoke Test
- Command: `node scripts/api/smoke-compiled.mjs`
- Result: 3 passed drills:
  - Healthy process smoke: all migrations applied, verified `procureflow_app` active connection and non-superuser flags, verified POST `/v1/organizations` succeeds.
  - Unavailable process smoke: verified 503 response without credential leakage.
  - Bootstrap failure drill: verified clean exit on invalid port.
