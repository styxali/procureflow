# PF-06 Finding Resolutions

This document details the resolutions applied to each finding identified during the PF-06 engineering review.

---

## Resolutions

### 1. PF06-REV-001: Historical 404 Ready Assertion in E2E Suite
- **Fix:** Replaced the legacy 404 assertion in `apps/api/test/health-live.e2e-spec.ts` with assertions verifying that `GET /health/live` remains HTTP 200 during unconfigured database state and `GET /health/ready` returns HTTP 503 with status `down`.
- **Proof:** `health-live.e2e-spec.ts` passes cleanly in Jest with 2 passing tests.

### 2. PF06-REV-002: TypeScript Sub-Project Reference TS6310
- **Fix:** Removed the `"references"` field from `apps/api/tsconfig.json`. Allowed TypeScript and SWC to resolve `@procureflow/database` via standard package resolution (`exports` in `packages/database/package.json`).
- **Proof:** `pnpm typecheck` (`tsc --build --noEmit`) passes with exit code 0 across the entire monorepo.

### 3. PF06-REV-003: Strict Lint Violations in Service and Spec
- **Fix:** Updated `DatabaseService.onApplicationShutdown()` signature to omit unused arguments. Added explicit type parameter `jest.requireActual<typeof import("@procureflow/database")>` in `database.service.spec.ts`.
- **Proof:** `pnpm lint` (`eslint .`) passes with 0 errors and 0 warnings.

### 4. PF06-REV-004: Unused Stream Buffers in Compiled Smoke Script
- **Fix:** Updated `scripts/api/smoke-compiled.mjs` to incorporate `stdoutData` and `stderrData` in exception diagnostics when server readiness polling exceeds the timeout deadline.
- **Proof:** ESLint clean and smoke test passes all 3 scenarios.

### 5. PF06-REV-005: Sensitive Information Disclosure via Health Endpoints
- **Fix:** Implemented strict error suppression in `DatabaseHealthIndicator.isHealthy()`. Handled exceptions by throwing `HealthCheckError` with a fixed, static payload `{ database: { status: "down", message: "Database ping failed" } }`.
- **Proof:** Automated assertions in `apps/api/test/database-readiness.e2e-spec.ts` and `scripts/api/smoke-compiled.mjs` explicitly assert that passwords, ports, hosts, SQL queries, and error strings (`ECONNREFUSED`, `password authentication failed`) never appear in response payloads.

### 6. PF06-REV-006: Hosted Quick Failure (Run 35510276248) Resolution
- **Fix:** Switched workspace package type exports in `packages/database/package.json` and `packages/config/package.json` to source declarations (`"types": "./src/index.ts"`). Added `moduleNameMapper` in `apps/api/jest.config.cjs` to resolve `@procureflow/*` packages to source during test runs prior to build.
- **Proof:** Cleared all `dist/` directories and verified `pnpm ci:quick`, `pnpm ci:deep`, and `pnpm check` on supported Node v24.18.0. All 18 suites (78 tests) pass with 100% coverage, ESLint reports 0 errors and 0 warnings, and compiled smoke tests succeed cleanly.

---

## Status Summary

All 6 findings are fully resolved with deterministic automated proofs. Zero open issues remain.
