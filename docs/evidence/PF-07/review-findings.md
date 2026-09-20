# PF-07 Engineering Review Findings

This document records the engineering findings, edge cases, and architectural resolutions identified during the design, implementation, and architectural review of PF-07.

---

## Findings Summary

| ID | Title | Severity | Disposition |
|---|---|---|---|
| PF07-REV-001 | Eager `DATABASE_CLIENT` provider resolution vs. lazy client initialization | HIGH | RESOLVED |
| PF07-REV-002 | Prisma 7 driver adapter constraint metadata differs from standard engine target format | MEDIUM | RESOLVED |
| PF07-REV-003 | ESLint type-aware rules flagged untyped `pg` usage, unbound methods, and conditional `expect` | MEDIUM | RESOLVED |
| PF07-REV-004 | Global URI versioning threatened to break unversioned operational health endpoints | HIGH | RESOLVED |
| PF07-REV-005 | Removal of Proxy/lifecycle-interception mechanism and restoration of direct `DATABASE_CLIENT` provider graph | HIGH | RESOLVED |
| PF07-REV-006 | Removal of implicit `defaultVersion` in application configuration boundary | MEDIUM | RESOLVED |

---

## Detailed Findings

### PF07-REV-001: Eager `DATABASE_CLIENT` Provider Resolution vs. Lazy Client Initialization
- **Severity:** HIGH
- **Description:** PF-06 established the invariant that database connection pools must initialize lazily so that an unconfigured or unavailable database does not crash application bootstrap, preserving process liveness (`GET /health/live` returns 200). However, registering `DATABASE_CLIENT` in `DatabaseModule` via `useFactory: (service: DatabaseService) => service.getClient().prisma` caused NestJS to eagerly call `service.getClient()` during singleton instantiation. When `DATABASE_URL` was omitted, bootstrap threw `DatabaseConfigError`, breaking `database-readiness.e2e-spec.ts`.
- **Resolution:** Initially mitigated via an interim proxy. Fully superseded by **PF07-REV-005**, which restored the canonical provider graph with direct `DATABASE_CLIENT` factory provisioning, lazy pool instantiation, and unconfigured fallback handling without any proxying or lifecycle interception.

### PF07-REV-002: Prisma 7 Driver Adapter Constraint Metadata Format
- **Severity:** MEDIUM
- **Description:** Under standard Prisma engines, a unique constraint violation emits error code `P2002` with `meta.target: string[]` (e.g. `["slug"]`). However, under Prisma 7 with `@prisma/adapter-pg`, driver-level error details are located at `meta.driverAdapterError.cause.constraint.index === "organizations_slug_key"`. Inspecting only `meta.target` resulted in failure to identify slug conflicts under driver adapter execution.
- **Resolution:** In `PrismaOrganizationRepository`, the persistence adapter inspects both `meta.driverAdapterError?.cause?.constraint?.index === "organizations_slug_key"` and `meta.target` array containing `"slug"`. This guarantees deterministic detection across all Prisma runtime modes without parsing human-readable error strings.

### PF07-REV-003: ESLint Strict Type-Aware Rules in Tests and Mocks
- **Severity:** MEDIUM
- **Description:** ESLint flagged three categories of violations:
  1. Importing `pg` in `apps/api/test/create-organization.e2e-spec.ts` where `pg` was not a direct dependency in `apps/api/package.json`, causing TypeScript to infer `error` types.
  2. Inspecting `response.body` properties using dot notation on untyped Supertest responses (`@typescript-eslint/no-unsafe-member-access`).
  3. Testing mocks in `configure-application.spec.ts` and `create-organization.service.spec.ts` directly on interface references triggered `@typescript-eslint/unbound-method`, and `try/catch` with `fail()` in `organizations.controller.spec.ts` violated `jest/no-conditional-expect`.
- **Resolution:**
  1. Replaced `pg` in `create-organization.e2e-spec.ts` with typed `createDatabaseClient` from `@procureflow/database`, utilizing Prisma's `$executeRawUnsafe` for role/schema initialization and `adminClient.prisma.organization` for row verification.
  2. Defined explicit response interfaces (`OrganizationResponseBody`, `ErrorResponseBody`) for Supertest assertion safety.
  3. Declared standalone `jest.Mock` variables to prevent unbound-method warnings and restructured controller exception assertions to unconditional outer-scope expectations.

### PF07-REV-004: Global URI Versioning Impact on Operational Health Probes
- **Severity:** HIGH
- **Description:** Enabling URI versioning via `app.enableVersioning({ type: VersioningType.URI })` applies a global `/v1` prefix to all controller endpoints by default if controllers do not specify versions. If operational health probes become `/v1/health/live` and `/v1/health/ready`, existing container orchestrators (Kubernetes liveness/readiness probes) and load balancer routing rules would fail with HTTP 404.
- **Resolution:** Decorated `HealthController` with `@Controller({ path: "health", version: VERSION_NEUTRAL })`. Verified through unit, integration, and compiled smoke tests that `/health/live` and `/health/ready` remain unversioned HTTP 200 endpoints, while `/v1/health/live` and `/organizations` (unversioned business route) return HTTP 404.

### PF07-REV-005: Restoration of Clean `DATABASE_CLIENT` Provider Graph and Elimination of Proxying
- **Severity:** HIGH
- **Description:** The initial resolution to PF07-REV-001 utilized a dynamic JavaScript `Proxy` over `DatabaseService.getClient().prisma` that trapped property access and filtered out NestJS lifecycle hook property names (`onModuleInit`, `onModuleDestroy`, etc.). While functional, this inverted provider dependency direction (making `DATABASE_CLIENT` depend on `DatabaseService` rather than `DATABASE_CLIENT` providing the root Prisma instance), introduced runtime proxy overhead, and coupled persistence to NestJS container lifecycle inspection names.
- **Resolution:** Removed the Proxy and lifecycle interception entirely. Restored the canonical provider graph:
  ```
  DATABASE_CONFIG -> databaseClientProvider (DATABASE_CLIENT) -> DatabaseService
  ```
  1. `databaseClientProvider` factory creates the one actual `PrismaClient` using `createDatabaseClient`.
  2. Fallback unconfigured connection strings safely handle `null` configuration without throwing during module compilation.
  3. `PrismaOrganizationRepository` directly injects `@Inject(DATABASE_CLIENT) private readonly client: PrismaClient` without depending on `DatabaseService`.
  4. `DatabaseService` injects `@Inject(DATABASE_CLIENT)` and acts as the sole lifecycle disconnect owner (`close()`, `onApplicationShutdown()`, `onModuleDestroy()`).
  5. Tested and verified that no `Proxy` exists (`util.types.isProxy(client) === false`), single client instance identity is maintained, and duplicate client construction is prevented.

### PF07-REV-006: Removal of Implicit Default Version from configureApplication
- **Severity:** MEDIUM
- **Description:** `configureApplication()` initially passed `defaultVersion: "1"` to `enableVersioning()`. This created implicit routing behavior where controllers without explicit version declarations defaulted to version 1.
- **Resolution:** Removed `defaultVersion` from `configureApplication()`. Controllers now explicitly own their version declarations (`OrganizationsController` specifies `version: "1"`, `HealthController` specifies `version: VERSION_NEUTRAL`). Unversioned requests to `/organizations` strictly return HTTP 404.
