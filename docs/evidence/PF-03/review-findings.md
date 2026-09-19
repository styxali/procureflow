# PF-03 Adversarial Self-Review Findings

* **Review Type:** Staff-level backend/process-lifecycle adversarial self-review
* **Scope:** ProcureFlow PF-03 (First NestJS Express API Through TDD)
* **Date:** 2026-09-19
* **Reviewer:** Antigravity (Pair Programming Assistant)

---

## 1. 22-Point Falsification Checklist

| # | Falsification Check | Status | Finding / Evidence |
|---|---|---|---|
| 1 | Liveness is accidentally readiness | FALSIFIED (Clean) | `GET /health/live` strictly verifies process liveness; `GET /health/ready` returns HTTP 404 (proven via acceptance tests). |
| 2 | Liveness depends on future services | FALSIFIED (Clean) | `HealthController` has zero injected dependencies; returns static payload with zero external calls. |
| 3 | Endpoint leaks operational information | FALSIFIED (Clean) | Payload strictly returns `{ "status": "ok", "service": "procureflow-api" }`. No hostname, env, git SHA, version, uptime, or credentials. |
| 4 | Controller is coupled to Express APIs | FALSIFIED (Clean) | Standard NestJS controller returning plain object. Zero imports of `@Res()`, `@Req()`, or Express `Response`. |
| 5 | Test claims HTTP acceptance but bypasses HTTP | FALSIFIED (Clean) | Supertest issues real HTTP request against in-memory HTTP server instance created by `createNestApplication`. |
| 6 | Test app handles leak | FALSIFIED (Clean) | `app.close()` is awaited in `afterAll`. `jest --detectOpenHandles --forceExit=false` passes with zero leaks. |
| 7 | Test instances install signal listeners | FALSIFIED (Clean) | `enableShutdownHooks()` is called exclusively in `main.ts`, never in test suite. |
| 8 | `main.ts` has no real process proof | FALSIFIED (Clean) | Verified via independent compiled process smoke test running `node apps/api/dist/main.js`. |
| 9 | Smoke runs source instead of compiled JS | FALSIFIED (Clean) | Smoke invokes `node apps/api/dist/main.js` directly (no `ts-node`, `tsx`, or Nest CLI). |
| 10 | Smoke uses fake or in-process requests instead of TCP | FALSIFIED (Clean) | Smoke issues real TCP loopback requests using Node's native `http.request`. |
| 11 | Startup wait is unbounded | FALSIFIED (Clean) | Bounded by `STARTUP_TIMEOUT_MS = 10000` with 100ms polling interval. |
| 12 | Shutdown wait is unbounded | FALSIFIED (Clean) | Bounded by `SHUTDOWN_TIMEOUT_MS = 5000` with 50ms polling interval. |
| 13 | Smoke failure leaks child process | FALSIFIED (Clean) | Protected by `try...finally`, process exit hooks, and fallback `SIGKILL`. |
| 14 | SIGTERM proof only checks `kill()` rather than actual exit | FALSIFIED (Clean) | Waits on child process `'exit'` event promise to confirm termination. |
| 15 | Bootstrap failure can exit zero | FALSIFIED (Clean) | Negative test proves bootstrap failure (invalid port) produces exit code 1. |
| 16 | Nest/TypeScript/Jest/SWC versions conflict | IDENTIFIED (Resolved) | See PF03-REV-001 (NestJS 12 ESM incompatibility resolved by pinning 11.2.5). |
| 17 | Adding `apps/api` broke root Jest or TypeScript references | FALSIFIED (Clean) | Root `tsconfig.json`, `tsconfig.build.json`, and `jest.config.cjs` all register `apps/api`. |
| 18 | Coverage excludes ordinary runtime behavior improperly | FALSIFIED (Clean) | Only `main.ts` excluded due to separate process smoke proof. `AppModule`, `HealthModule`, and `HealthController` have 100% coverage. |
| 19 | Out-of-scope technology leaked | FALSIFIED (Clean) | Zero database, broker, auth, tenancy, telemetry, Docker, or AI dependencies. |
| 20 | Unsupported performance or production-grade claims exist | FALSIFIED (Clean) | ADR-0003 and docs avoid unsupported performance claims. |
| 21 | Evidence claims remote CI or deployment | FALSIFIED (Clean) | Clearly documented as local offline verification; CI deferred to PF-04. |
| 22 | Repository verifier misses obvious PF-03 drift | FALSIFIED (Clean) | `scripts/repository/verify.sh` validates all PF-03 files, packages, and invariants fail-closed. |

---

## 2. Findings Summary

| ID | Title | Severity | Disposition |
|---|---|---|---|
| PF03-REV-001 | NestJS 12 Pure ESM Incompatibility with Jest 30 CommonJS Runner | HIGH | ACCEPTED — Resolved in PF-03 |
| PF03-REV-002 | NestJS Module Controller Export Violation in Initial HealthModule Refactor | MEDIUM | ACCEPTED — Resolved in PF-03 |
| PF03-REV-003 | Supertest `any` Type Violation in E2E Acceptance Specification | LOW | ACCEPTED — Resolved in PF-03 |
| PF03-REV-004 | Unused Variables and Unhandled Catch in Smoke Runner Helper | LOW | ACCEPTED — Resolved in PF-03 |

---

## 3. Detailed Findings

### PF03-REV-001: NestJS 12 Pure ESM Incompatibility with Jest 30 CommonJS Runner

* **Severity:** HIGH
* **Exact Evidence:**
  When installing `@nestjs/*` packages without explicit pinning, npm/pnpm resolved `@nestjs/common@12.0.1` and `@nestjs/core@12.0.1` (released late August 2026). NestJS 12 transitioned all packages to pure ES Modules (`"type": "module"`). When Jest 30 ran tests through `@swc/jest` in CommonJS mode, importing `@nestjs/testing` threw a fatal error:
  ```text
  Error [ERR_REQUIRE_ESM]: require() of ES Module .../@nestjs/testing/index.js from .../health-live.e2e-spec.ts not supported.
  Instead change the require of index.js in ... to a dynamic import() which is available in all CommonJS modules.
  ```
* **Failure Scenario:**
  All Jest tests in `@procureflow/api` fail on startup, breaking the entire testing toolchain.
* **Smallest Correction:**
  Exact-pin `@nestjs/*` packages (`@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express`, `@nestjs/testing`) to `11.2.5`, which is the latest stable production LTS release maintaining full CommonJS compatibility with Jest 30.
* **Disposition:** ACCEPTED — Resolved in PF-03.

---

### PF03-REV-002: NestJS Module Controller Export Violation in Initial HealthModule Refactor

* **Severity:** MEDIUM
* **Exact Evidence:**
  During the TDD REFACTOR phase, `HealthController` was added to `HealthModule`'s `exports: [HealthController]` array. NestJS module bootstrap threw:
  ```text
  Error: Nest cannot export a provider/module that is not a part of the currently processed module (HealthModule). Please verify whether the exported HealthController is available in this particular context.
  ```
* **Failure Scenario:**
  Application bootstrap crashes on initialization when creating the Nest application instance.
* **Smallest Correction:**
  Controllers are registered in `controllers: [HealthController]` and are automatically routed by NestJS; they must not be placed in `exports`. Removed `exports: [HealthController]` from `HealthModule`.
* **Disposition:** ACCEPTED — Resolved in PF-03.

---

### PF03-REV-003: Supertest `any` Type Violation in E2E Acceptance Specification

* **Severity:** LOW
* **Exact Evidence:**
  In `apps/api/test/health-live.e2e-spec.ts`, `app.getHttpServer()` returns `any` from `@nestjs/common`'s `INestApplication` interface. Passing it directly to `request(app.getHttpServer())` was flagged by `@typescript-eslint/no-unsafe-argument`:
  ```text
  apps/api/test/health-live.e2e-spec.ts:31:15 - error @typescript-eslint/no-unsafe-argument: Unsafe argument of type `any` assigned to a parameter of type `Server | string`.
  ```
* **Failure Scenario:**
  `pnpm lint` fails during workspace quality checks.
* **Smallest Correction:**
  Import `Server` from `node:http` and cast the return value: `const server = app.getHttpServer() as Server; request(server)...`.
* **Disposition:** ACCEPTED — Resolved in PF-03.

---

### PF03-REV-004: Unused Variables and Unhandled Catch in Smoke Runner Helper

* **Severity:** LOW
* **Exact Evidence:**
  In `scripts/api/smoke-compiled.mjs`, initial negative test helper accumulated output into an unused `data` variable and had an unhandled promise catch block that could swallow unexpected errors.
* **Failure Scenario:**
  Potential false positives during negative testing if child process fails for unintended reasons.
* **Smallest Correction:**
  Cleaned up stream handling, bound error propagation explicitly, and ensured process exit status is strictly asserted.
* **Disposition:** ACCEPTED — Resolved in PF-03.
