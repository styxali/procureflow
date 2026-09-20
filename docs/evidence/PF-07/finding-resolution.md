# PF-07 Finding Resolutions

This document details the resolutions applied to each finding identified during the PF-07 engineering review and subsequent architecture refinement.

---

## Resolutions

### 1. PF07-REV-001 & PF07-REV-005: Canonical `DATABASE_CLIENT` Provider Graph & Proxy Removal
- **Fix:** Removed the interim `Proxy` mechanism and restored the canonical provider dependency direction:
  ```
  DATABASE_CONFIG -> databaseClientProvider (DATABASE_CLIENT) -> DatabaseService
  ```
  `databaseClientProvider` factory provisions the real `PrismaClient` using `createDatabaseClient()`.
  When `DATABASE_CONFIG` is `null`, a fallback connection string (`"postgresql://unconfigured:5432/unconfigured"`) is used, allowing NestJS singleton container compilation to succeed lazily without establishing eager socket connections.
  `PrismaOrganizationRepository` injects `@Inject(DATABASE_CLIENT) private readonly client: PrismaClient` directly.
  `DatabaseService` injects `@Inject(DATABASE_CLIENT)` and remains the sole owner of ping and disconnect/lifecycle teardown.
- **Proof:**
  - `apps/api/src/database/database.module.spec.ts` verifies:
    1. `DATABASE_CLIENT` resolves to one identical client instance per Nest app context.
    2. `DatabaseService` receives and uses that same client.
    3. `PrismaOrganizationRepository` receives that same client.
    4. Provider is singleton scoped (not request/transient scoped).
    5. `DatabaseService` is the sole lifecycle disconnect owner.
    6. No `Proxy` exists (`util.types.isProxy(client) === false`).
    7. No duplicate `PrismaClient` construction occurs.
  - `apps/api/test/database-readiness.e2e-spec.ts` verifies that `GET /health/live` returns HTTP 200 and `GET /health/ready` returns HTTP 503 when `DATABASE_URL` is unconfigured or unavailable.

### 2. PF07-REV-002: Prisma 7 Driver Adapter and Standard Target Detection
- **Fix:** In `apps/api/src/organizations/infrastructure/prisma-organization.repository.ts`, expanded the unique constraint violation check on Prisma error code `P2002` to inspect both `meta.driverAdapterError.cause.constraint.index === "organizations_slug_key"` and `meta.target` containing `"slug"`.
- **Proof:** `apps/api/src/organizations/infrastructure/prisma-organization.repository.spec.ts` verifies both driver adapter constraint metadata and standard engine target arrays translate correctly to `OrganizationSlugConflictError`. `apps/api/test/create-organization.e2e-spec.ts` proves that real PostgreSQL 18 unique index collisions yield HTTP 409 Conflict.

### 3. PF07-REV-003: Strict ESLint Compliance and Type-Safe Assertions
- **Fix:**
  1. Refactored `apps/api/test/create-organization.e2e-spec.ts` to use `@procureflow/database`'s `createDatabaseClient` instead of an unpinned direct `pg` import.
  2. Declared explicit response interfaces (`OrganizationResponseBody`, `ErrorResponseBody`) for Supertest responses.
  3. Replaced interface method mocking in `configure-application.spec.ts` and `create-organization.service.spec.ts` with standalone `jest.Mock` variables to prevent `@typescript-eslint/unbound-method` errors.
  4. Restructured controller conflict exception assertions in `organizations.controller.spec.ts` to unconditional outer-scope expectations to eliminate `jest/no-conditional-expect` and `jest/no-jasmine-globals`.
- **Proof:** `pnpm lint` (`eslint .`) reports 0 errors and 0 warnings across all packages and apps.

### 4. PF07-REV-004 & PF07-REV-006: Version-Neutral Operational Health Routing and Explicit Controller Versioning
- **Fix:** Decorated `HealthController` with `@Controller({ path: "health", version: VERSION_NEUTRAL })` in `apps/api/src/health/health.controller.ts`. Removed `defaultVersion: "1"` from `configureApplication()`, ensuring that controllers explicitly declare their versions.
- **Proof:** Integration test `create-organization.e2e-spec.ts` and compiled smoke test `scripts/api/smoke-compiled.mjs` verify that `GET /health/live` and `GET /health/ready` remain HTTP 200 without `/v1` prefix, while `/v1/health/live` returns HTTP 404 and unversioned `/organizations` returns HTTP 404.

---

## Status Summary

All findings and architectural refinements are fully resolved with verified automated test suites. Zero regressions or open issues remain.
