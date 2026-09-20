# ProcureFlow PF-03 — First NestJS Express API Through TDD

**Project:** PF-03
**Status:** Approved for implementation
**Depends on:** PF-01 and PF-02

## Outcome
Create the first real ProcureFlow backend process and prove its HTTP and process lifecycle contracts.

## Scope
- @procureflow/api
- NestJS with Express
- Supertest HTTP acceptance
- GET /health/live
- AppModule
- HealthModule and HealthController
- production main.ts
- HOST and PORT binding
- shutdown hooks
- compiled JavaScript process smoke
- real loopback TCP request
- SIGTERM lifecycle proof
- bootstrap-failure proof
- ADR-0003
- repository verifier expansion
- factual PF-03 evidence
- risk and failure-mode review and finding triage

## HTTP contract
GET /health/live returns HTTP 200 application/json.
Exact body: status=ok, service=procureflow-api.

GET /health/ready must not exist.

## Liveness invariant
Liveness means only that the process is alive and the HTTP stack can serve a request.
It must never depend on PostgreSQL, RabbitMQ, Redis, OIDC, AI, object storage, or another external dependency.

## Adapter boundary
Express is infrastructure. Ordinary controllers must not use raw Express Response APIs.

## TDD
Capture real RED, GREEN and REFACTOR evidence.
RED must fail because the liveness behavior does not exist, not because tooling is broken.
REFACTOR moves the stable contract into HealthModule and HealthController.

## Process lifecycle
Production bootstrap creates Nest, enables shutdown hooks, defaults HOST to 0.0.0.0 and PORT to 3000, listens, and exposes bootstrap failure with a non-zero process result.

## Compiled smoke
scripts/api/smoke-compiled.mjs is the reusable process-smoke authority.
It must run node apps/api/dist/main.js, use real TCP, bound startup and shutdown, verify the exact HTTP response, send SIGTERM, prove actual exit, prove bootstrap failure, and clean child processes on every path.

## Coverage
Target 100 percent for AppModule, HealthModule and HealthController.
main.ts lifecycle may be proved by process smoke instead of line coverage.

## Non-goals
No readiness, database, Prisma, Testcontainers, RabbitMQ, Redis, identity, tenancy, telemetry, OpenAPI, Docker, CI, act, Azure, AI, business endpoints, or benchmarks.

## Local final gate
Frozen install, format, lint, typecheck, tests, coverage, build, open-handle proof, compiled-process smoke, repository verifier and pnpm check must pass.

Remote CI does not exist yet.

## Merge
Squash merge, reverify from main, rerun process smoke, attach proof, then close the issue.
