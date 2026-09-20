## Problem / Context

ProcureFlow previously established repository governance (PF-01) and a TypeScript/Jest quality baseline with `@procureflow/config` (PF-02), but lacked an executable HTTP API service, application framework, or production process lifecycle proof.

Refs #5

## Outcome

Establishes the `@procureflow/api` workspace application powered by NestJS on Express, implements the adapter-neutral `GET /health/live` liveness endpoint through strict TDD, proves the non-existence of `GET /health/ready` (404), implements a production process bootstrap with signal shutdown hooks, and introduces an offline, loopback TCP-based compiled process smoke authority (`scripts/api/smoke-compiled.mjs`) verifying graceful `SIGTERM` termination, port release, and non-zero exit on bootstrap failure without secret leakage.

## Scope

### Included
- Workspace package: `apps/api/` (`@procureflow/api`).
- Exact-pinned runtime dependencies: `@nestjs/common@11.2.5`, `@nestjs/core@11.2.5`, `@nestjs/platform-express@11.2.5`, `reflect-metadata@0.2.2`, `rxjs@7.8.2`.
- Exact-pinned testing dependencies: `@nestjs/testing@11.2.5`, `supertest@7.2.2`, `@types/supertest@7.2.1`.
- HTTP liveness endpoint: `GET /health/live` returning HTTP 200 `{ "status": "ok", "service": "procureflow-api" }`.
- Negative readiness proof: `GET /health/ready` returns HTTP 404.
- Adapter-neutral controller implementation without raw Express `Response` or `@Res()` decorators.
- Isolated Supertest acceptance test suite (`apps/api/test/health-live.e2e-spec.ts`).
- Production bootstrap in `apps/api/src/main.ts` with `enableShutdownHooks()`, `0.0.0.0` host default, and non-zero exit on failure.
- Compiled process smoke runner: `scripts/api/smoke-compiled.mjs` verifying `node apps/api/dist/main.js` over real TCP loopback.
- ADR-0003: `docs/adr/0003-use-nestjs-with-express.md`.
- Extended repository verifier: `scripts/repository/verify.sh` verifying all PF-03 invariants fail-closed.
- Root commands: `pnpm test:smoke:api`, integrated into `pnpm check`.
- 100% statement, branch, function, and line coverage on `AppModule`, `HealthModule`, and `HealthController`.
- Risk and failure-mode review and finding resolution under `docs/evidence/PF-03/`.

### Explicitly Excluded (Non-Goals)
- No readiness probe (`GET /health/ready`).
- No database or ORM layer (PostgreSQL, Prisma, Testcontainers).
- No message brokers or background job queues (RabbitMQ, Redis, BullMQ).
- No authentication, authorization, OIDC, or multi-tenancy.
- No telemetry, OpenTelemetry, Prometheus metrics, or structured logging frameworks.
- No Docker containers, Dockerfile, or docker-compose topology.
- No GitHub Actions CI pipelines (deferred to PF-04).
- No Azure runner operations or cloud deployments.
- No AI/LLM runtime integrations.
- No business domain endpoints.

## Authority and Invariants

- **Liveness Authority**: Liveness proves only that the Node process is alive, listening, and responsive on the event loop. It strictly does not inspect or depend on external services (databases, brokers, disks, or downstream systems).
- **Readiness Boundary**: Readiness probe does not exist in PF-03 and returns HTTP 404. Readiness probing will be introduced in future slices when dependencies actually exist.
- **Information Disclosure Invariant**: The liveness payload returns only `{ "status": "ok", "service": "procureflow-api" }`. It never exposes hostnames, environment variables, build SHAs, versions, uptimes, tenant info, credentials, or network topology.
- **Process Exit Authority**: Bootstrap failures must produce a non-zero exit code (1) and log the failure without leaking sensitive environment contents.
- **Git Authority**: The maintainer (@styxali) exclusively executes Git/GitHub commands; automated scripts execute zero Git commands.

## Architecture and Design

- **NestJS on Express**: NestJS provides modular structure and dependency injection; Express acts as the underlying HTTP engine. Controllers return plain JavaScript objects, maintaining adapter neutrality.
- **Isolated Acceptance Testing**: Supertest runs against an in-memory NestJS HTTP server instance initialized via `createNestApplication()` and closed cleanly in `afterAll()`. Tests do not install OS signal hooks.
- **Compiled Process Verification**: Real process execution is tested separately from Jest unit tests. `scripts/api/smoke-compiled.mjs` launches `node apps/api/dist/main.js` as an independent child process, interacts via real TCP requests, verifies `SIGTERM` shutdown, and confirms port release.

## Contracts

- **HTTP**:
  - `GET /health/live` -> HTTP 200, `Content-Type: application/json`, Body: `{ "status": "ok", "service": "procureflow-api" }`
  - `GET /health/ready` -> HTTP 404 (Proves readiness endpoint does not exist)
- **Database**: N/A
- **Events / Messages**: N/A
- **Schemas / Versions**: Monorepo package manifests conform to pnpm workspace protocol. Exact version pinning without floating ranges (`^`, `~`, `*`).
- **Configuration**:
  - `PORT`: defaults to `3000` (safe random port selection used in smoke test)
  - `HOST`: defaults to `0.0.0.0`

## Failure Modes

- **Port Conflict / Socket Invalidation**: If the server fails to bind or bootstrap, `main.ts` catches the error, outputs an error message, and exits with code `1`.
- **Termination Signal**: Upon receiving `SIGTERM`, NestJS shutdown hooks execute, the HTTP server closes gracefully, and the process terminates within bounded time.
- **Zombie Process Prevention**: The smoke test harnesses `try...finally`, process exit hooks, and fallback `SIGKILL` escalation to guarantee child processes are never orphaned.

## Security and Tenant Isolation

- **Zero Information Leakage**: Liveness probe exposes zero runtime metadata or infrastructure topology.
- **Zero Secrets in Repository**: Negative suspicious-file scan confirms zero `.env` or credential files exist in workspace.
- **Safe Bootstrap Failure Logging**: Bootstrap error logging reports error details without dumping environment variables or memory heaps.

## Observability

- **Logs**: Default NestJS application logger for bootstrap lifecycle.
- **Metrics**: N/A (Deferred to future slices).
- **Traces & Correlation IDs**: N/A (Deferred to future slices).

## Test and Verification Evidence

### Local Acceptance Tests (Supertest / Jest)
- `apps/api/test/health-live.e2e-spec.ts`:
  - `GET /health/live` returns HTTP 200 with `{ "status": "ok", "service": "procureflow-api" }`.
  - `GET /health/ready` returns HTTP 404.
- Total workspace tests: 9 tests across 2 projects (`@procureflow/config` and `@procureflow/api`), all passing.

### TDD RED / GREEN / REFACTOR Evidence
- **Phase 1 RED**: Acceptance spec written before endpoint implementation; caught expected 404 on `/health/live`. Captured in `docs/evidence/PF-03/red-http-output.txt`.
- **Phase 2 GREEN**: Minimal inline controller satisfying contract; tests passing. Captured in `docs/evidence/PF-03/green-http-output.txt`.
- **Phase 3 REFACTOR**: Modularized into `HealthModule` and `HealthController` imported by `AppModule`; HTTP contract invariant preserved. Captured in `docs/evidence/PF-03/refactor-http-output.txt`.

### Coverage & Open Handles Verification
- **100% Coverage**: Statements 100%, Branches 100%, Functions 100%, Lines 100% on `AppModule`, `HealthModule`, `HealthController`. Captured in `docs/evidence/PF-03/coverage-output.txt`.
- **Zero Open Handles**: `jest --detectOpenHandles --forceExit=false` runs cleanly with zero leaked handles. Captured in `docs/evidence/PF-03/open-handles-output.txt`.

### Compiled Process Smoke Verification
- Executed via `pnpm test:smoke:api` (`scripts/api/smoke-compiled.mjs`):
  1. Spawns compiled artifact: `node apps/api/dist/main.js`.
  2. Bounded startup polling over TCP loopback (`http://127.0.0.1:<port>/health/live`).
  3. Validates HTTP 200, `application/json` content type, and contract body match.
  4. Issues `SIGTERM` to child process.
  5. Validates bounded graceful shutdown and process exit.
  6. Confirms port is released and no listeners remain.
  7. Negative drill: executes with invalid port, confirming exit code `1` without secret dumping.
- Output captured in `docs/evidence/PF-03/process-smoke-output.txt` and `docs/evidence/PF-03/bootstrap-failure-output.txt`.

### Full Local Verification Suite
Clean execution across all quality gates via `pnpm check`:
1. `pnpm clean` (exit 0)
2. `pnpm install --frozen-lockfile` (exit 0)
3. `pnpm format:check` (exit 0)
4. `pnpm lint` (exit 0)
5. `pnpm typecheck` (exit 0)
6. `pnpm test` (exit 0, 9 passing)
7. `pnpm test:coverage` (exit 0, 100% coverage on required modules)
8. `pnpm build` (exit 0)
9. `pnpm test:smoke:api` (exit 0)
10. `pnpm repo:check` (exit 0)
11. `pnpm check` (exit 0)

Outputs captured in `docs/evidence/PF-03/full-verification-output.txt` and `docs/evidence/PF-03/build-output.txt`.

## Engineering Review and Verification Record

- **Planning**: Recorded in `docs/evidence/PF-03/implementation-notes.md`.
- **Maintainer Authority**: Maintainer created issue #5, branch `feat/5-api-liveness`, and PR #6. Zero unauthorized Git/GitHub commands were executed.
- **TDD Workflow**: Preserved real RED, GREEN, and REFACTOR test execution evidence.
- **Risk and Failure-Mode Review**: 22-point review checklist completed in `docs/evidence/PF-03/review-findings.md`.
- **Finding Triage & Resolution**: 4 findings triaged as ACCEPTED and resolved in `docs/evidence/PF-03/finding-resolution.md`.

## Review Findings and Resolution

- **PF03-REV-001 (HIGH)**: NestJS 12 converted to pure ESM, breaking Jest 30 CommonJS runner. -> ACCEPTED, exact-pinned `@nestjs/*@11.2.5` LTS.
- **PF03-REV-002 (MEDIUM)**: Initial refactor placed `HealthController` in `exports` array, causing Nest bootstrap crash. -> ACCEPTED, removed from `exports`.
- **PF03-REV-003 (LOW)**: Supertest `any` type assignment flagged by `@typescript-eslint/no-unsafe-argument`. -> ACCEPTED, typed as `Server`.
- **PF03-REV-004 (LOW)**: Unused variables and unhandled catch in smoke runner helper. -> ACCEPTED, cleaned and bound error handling.

## Limitations and Deferred Work

- **Remote CI Does Not Exist**: GitHub Actions CI is not implemented in this PR; it is scheduled for **PF-04**. The absence of remote checks must not be described as "CI passing."
- **Private Repository Rulesets**: GitHub rulesets remain `POLICY-ONLY` due to account tier restrictions.
- **Coverage Scope**: 100% coverage is achieved strictly for the initial API runtime surface (`AppModule`, `HealthModule`, `HealthController`); `main.ts` is verified separately via compiled process smoke.
- **No External Dependencies**: Database, message brokers, and caching are deferred to subsequent issues.

## Reviewer Focus

1. Verify that `GET /health/live` payload strictly returns `{ "status": "ok", "service": "procureflow-api" }` without operational metadata.
2. Verify that `GET /health/ready` returns HTTP 404.
3. Verify that `main.ts` process lifecycle is proven by `scripts/api/smoke-compiled.mjs` against compiled JavaScript (`dist/main.js`).
4. Verify that `@nestjs/*` dependencies are exact-pinned to `11.2.5` without range selectors.

## Post-Merge Verification

After squash-merging to `main`:
1. Checkout `main` and pull latest commit.
2. Run `pnpm clean && pnpm install --frozen-lockfile && pnpm check`.
3. Confirm clean zero-exit status across all gates on `main`.
4. Capture post-merge verification proof in `docs/evidence/PF-03/post-merge.md`.
5. Close Issue #5.

## Checklist

- [x] Issue intent matches the PR outcome.
- [x] Scope is strictly bounded.
- [x] Authority and invariants are explicit.
- [x] Tests and verification were actually executed.
- [x] Failure paths and negative behaviors were evaluated.
- [x] Security and tenant isolation boundaries were verified.
- [x] Observability additions are non-critical to business correctness.
- [x] Review findings were explicitly triaged (ACCEPTED / REJECTED / DEFERRED).
- [x] No secrets, private credentials, or temporary files are committed.
- [x] PR title follows Conventional Commits and is suitable as the squash commit subject on `main`.
