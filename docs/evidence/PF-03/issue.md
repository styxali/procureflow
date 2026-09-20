# ProcureFlow PF-03 Issue

## Problem
ProcureFlow has a strict TypeScript quality baseline but no real HTTP application process.

## Outcome
Create the first NestJS/Express API and prove a dependency-independent liveness contract through HTTP acceptance testing and real compiled-process lifecycle evidence.

## Acceptance criteria
- [ ] @procureflow/api exists as a workspace application.
- [ ] GET /health/live returns HTTP 200 JSON with status=ok and service=procureflow-api.
- [ ] /health/ready does not exist.
- [ ] Liveness depends on no external service.
- [ ] Supertest proves the HTTP contract.
- [ ] Production bootstrap enables shutdown hooks.
- [ ] Compiled-process smoke runs built JavaScript over real TCP.
- [ ] SIGTERM process exit is proven.
- [ ] Bootstrap failure exits non-zero.
- [ ] API lint, typecheck, test, coverage, build, open-handle and smoke checks pass.
- [ ] ADR-0003 records the Express-first decision.
- [ ] Repository verifier covers PF-03.
- [ ] Risk and failure-mode review and finding triage are recorded.
- [ ] Main is reverified after squash merge.

## Non-goals
No readiness, PostgreSQL, Prisma, Testcontainers, RabbitMQ, Redis, OIDC, authentication, authorization, tenancy, request IDs, tracing, metrics, OpenAPI, Docker, CI, act, Azure, AI, business endpoints, or benchmarks.

## Authority and invariants
- Liveness answers only whether the process and HTTP stack are alive.
- Liveness never depends on future external dependencies.
- NestJS and Express own HTTP adaptation only.
- Controllers remain adapter-neutral.
- Test lifecycle and production signal lifecycle remain distinct.
- Maintainer owns Git and GitHub operations.
- Development tooling must not execute git, gh, hub, or modify .git.

## Evidence
docs/evidence/PF-03/
