# PF-06 Engineering Review Findings

This document records the findings identified during the engineering review of PF-06.

---

## Findings Summary

| ID | Title | Severity | Disposition |
|---|---|---|---|
| PF06-REV-001 | Historical 404 assertion in `health-live.e2e-spec.ts` broke on new readiness endpoint | MEDIUM | RESOLVED |
| PF06-REV-002 | TypeScript project reference in `apps/api/tsconfig.json` triggered TS6310 on `--noEmit` | HIGH | RESOLVED |
| PF06-REV-003 | Unused parameter and untyped `jest.requireActual` violated strict linting rules | MEDIUM | RESOLVED |
| PF06-REV-004 | Unused stream buffers in `scripts/api/smoke-compiled.mjs` flagged by ESLint | LOW | RESOLVED |
| PF06-REV-005 | Health error payload risk of leaking database credentials, ports, or raw SQL | HIGH | RESOLVED |
| PF06-REV-006 | Hosted run 35510276248 Quick failure due to dist-dependent workspace type resolution | HIGH | RESOLVED |

---

## Detailed Findings

### PF06-REV-001: Historical 404 Ready Assertion in E2E Suite
- **Severity:** MEDIUM
- **Description:** In PF-03, `apps/api/test/health-live.e2e-spec.ts` asserted `GET /health/ready` returned HTTP 404 (non-existent). With PF-06 adding `GET /health/ready`, the test failed with 503 (since the test suite did not configure `DATABASE_URL`).
- **Resolution:** Updated `health-live.e2e-spec.ts` to assert that `GET /health/live` remains HTTP 200 during unconfigured database state and `GET /health/ready` returns HTTP 503 with sanitized status `down`.

### PF06-REV-002: TypeScript Sub-Project Reference TS6310 Under `tsc --build --noEmit`
- **Severity:** HIGH
- **Description:** Adding `"references": [{ "path": "../../packages/database" }]` to `apps/api/tsconfig.json` caused `tsc --build --noEmit` to fail with `TS6310: Referenced project ... may not disable emit`.
- **Resolution:** Reverted sub-project references in `apps/api/tsconfig.json`. Monorepo package resolution cleanly resolves `@procureflow/database` via `package.json` `exports` and `dist/index.d.ts` without sub-project reference emit conflicts.

### PF06-REV-003: Lint Violations in DatabaseService and Spec
- **Severity:** MEDIUM
- **Description:** ESLint flagged `_signal` parameter in `DatabaseService.onApplicationShutdown` as unused (`@typescript-eslint/no-unused-vars`) and `jest.requireActual` in `database.service.spec.ts` as untyped `any` assignment (`@typescript-eslint/no-unsafe-assignment`).
- **Resolution:** Removed the unused parameter from `onApplicationShutdown()` and parameterized `jest.requireActual<typeof import("@procureflow/database")>`.

### PF06-REV-004: Unused Stream Buffers in Compiled Smoke Script
- **Severity:** LOW
- **Description:** `stdoutData` and `stderrData` in `scripts/api/smoke-compiled.mjs` were collected but only used in drill routines, triggering `no-unused-vars`.
- **Resolution:** Wired `stdoutData` and `stderrData` into error diagnostics when server startup polling times out.

### PF06-REV-005: Sensitive Information Disclosure via Health Endpoints
- **Severity:** HIGH
- **Description:** If `DatabaseHealthIndicator` propagated raw database errors, PostgreSQL connection strings, hostnames, ports, passwords, or SQL queries would be returned to unauthenticated clients querying `/health/ready`.
- **Resolution:** Designed `DatabaseHealthIndicator` to catch all exceptions and return exclusively static, sanitized status payloads (`{ database: { status: "down", message: "Database ping failed" } }`). Verified via unit and integration tests asserting zero secret leakage.

### PF06-REV-006: Hosted Quick Failure (Run 35510276248) Due to Dist-Dependent Workspace Type Resolution
- **Severity:** HIGH
- **Description:** GitHub-hosted manual Full run 35510276248 stopped during Quick Validation ESLint with annotations on `apps/api/src/database/database.service.spec.ts` (e.g., `Unsafe member access .mockReturnValue on a type that cannot be resolved`, `Unsafe assignment of an error typed value`). In fresh checkouts, `ci:quick` runs before packages are built. Because `packages/database/package.json` declared `"types": "./dist/index.d.ts"`, TypeScript project service treated `@procureflow/database` as an unresolved error type in the absence of built `dist/` artifacts.
- **Why Local Missed It:** Local validation executed in a state where `packages/database/dist` had already been generated from prior builds, masking the missing fresh-checkout development type resolution.
- **Resolution:** Updated workspace package exports in `packages/database/package.json` and `packages/config/package.json` to declare `"types": "./src/index.ts"`, enabling direct TypeScript source resolution during development, linting, and typechecking without requiring pre-build artifacts. Updated `apps/api/jest.config.cjs` with `moduleNameMapper` to map workspace packages to source. Verified clean pass on supported Node v24.18.0 from a clean state without `dist/` directories.
