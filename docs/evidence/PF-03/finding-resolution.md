# PF-03 Finding Resolution Record

* **Review Type:** Staff-level backend/process-lifecycle adversarial self-review
* **Date:** 2026-09-19
* **Project:** ProcureFlow PF-03 (First NestJS Express API Through TDD)

---

## 1. Triage Table

| Finding ID | Title | Disposition | Target / Status | Verification |
|---|---|---|---|---|
| PF03-REV-001 | NestJS 12 Pure ESM Incompatibility with Jest 30 CommonJS Runner | ACCEPTED | Fixed in PF-03 | `pnpm test` and `pnpm test:coverage` pass cleanly across all projects with `@nestjs/*@11.2.5` |
| PF03-REV-002 | NestJS Module Controller Export Violation in Initial HealthModule Refactor | ACCEPTED | Fixed in PF-03 | `pnpm test` and `apps/api/test/health-live.e2e-spec.ts` pass without module bootstrap errors |
| PF03-REV-003 | Supertest `any` Type Violation in E2E Acceptance Specification | ACCEPTED | Fixed in PF-03 | `pnpm lint` reports zero errors, zero warnings across all workspace packages |
| PF03-REV-004 | Unused Variables and Unhandled Catch in Smoke Runner Helper | ACCEPTED | Fixed in PF-03 | `pnpm test:smoke:api` executes cleanly and validates negative exit code and error reporting |

---

## 2. Detailed Resolutions

### PF03-REV-001
* **Finding:** `@nestjs/*` packages at major version 12 are pure ES Modules, incompatible with Jest 30 CommonJS test execution under `@swc/jest`.
* **Disposition:** ACCEPTED
* **Resolution:** Exact-pinned `@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express`, and `@nestjs/testing` to `11.2.5` in `apps/api/package.json`.
* **Verification:** `pnpm test` executes all test suites without ESM loader errors.

### PF03-REV-002
* **Finding:** NestJS threw a runtime exception when `HealthController` was included in `HealthModule`'s `exports` array.
* **Disposition:** ACCEPTED
* **Resolution:** Removed `exports: [HealthController]` from `HealthModule`, retaining it exclusively in `controllers: [HealthController]`.
* **Verification:** `apps/api/test/health-live.e2e-spec.ts` and `apps/api/src/main.ts` initialize application modules successfully.

### PF03-REV-003
* **Finding:** `@typescript-eslint/no-unsafe-argument` reported lint error when passing untyped `app.getHttpServer()` to Supertest.
* **Disposition:** ACCEPTED
* **Resolution:** Imported `Server` from `node:http` and typed `const server = app.getHttpServer() as Server;` before passing to `request(server)`.
* **Verification:** `pnpm lint` passes with 0 errors and 0 warnings.

### PF03-REV-004
* **Finding:** Unused variables and unhandled promise catch block in `scripts/api/smoke-compiled.mjs`.
* **Disposition:** ACCEPTED
* **Resolution:** Cleaned up unused variables and bound process error propagation explicitly.
* **Verification:** `pnpm test:smoke:api` and `pnpm check` pass with exit code 0.
