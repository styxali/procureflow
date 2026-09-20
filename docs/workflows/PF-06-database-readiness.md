# PF-06 — NestJS Database Integration and Readiness

## Outcome
Connect the proven NestJS API and PostgreSQL boundary through one explicit runtime lifecycle and expose database-backed readiness without coupling liveness to PostgreSQL.

## Invariants
- One Nest application owns one database client lifecycle.
- Liveness is process-only.
- Readiness depends on PostgreSQL availability.
- PostgreSQL failure returns readiness 503 without making liveness fail.
- Health responses never expose credentials, SQL, stack traces, or raw database errors.
- PF-05 schema and migration history are unchanged.

## Included
- NestJS database runtime module/service boundary
- explicit DATABASE_URL configuration
- one Prisma lifecycle
- graceful disconnect
- database health indicator
- GET /health/ready
- real PostgreSQL readiness integration tests
- compiled healthy/unavailable database smoke proof
- ADR, guide, runbook, CI and evidence

## Excluded
- business repositories/endpoints
- RLS/tenancy/authentication
- RabbitMQ/Redis
- telemetry/SLOs
- deployment

## Required gates
- ci:quick
- ci:deep
- pnpm check
- hosted Full before merge
- main Quick + Deep after merge

---

## Architecture Summary

```
AppModule
  ├── DatabaseModule (exports DatabaseService, DATABASE_CONFIG)
  │     ├── DATABASE_CONFIG (DI symbol token for validated ApiDatabaseConfig)
  │     └── DatabaseService (lazy client, SELECT 1 ping, graceful shutdown)
  └── HealthModule (TerminusModule, DatabaseModule)
        ├── HealthController
        │     ├── GET /health/live  (200 OK, process-only liveness)
        │     └── GET /health/ready (200 OK when PG up, 503 when down)
        └── DatabaseHealthIndicator (sanitized health reporting, zero secret leakage)
```

---

## Verification Record

| Verification Area | Method | Scope / Invariant Verified | Result |
|---|---|---|---|
| Governance & Invariants | `pnpm repo:check` | All 9 quality gate check suites pass | **PASS** |
| Code Formatting | `pnpm format:check` | Prettier code style validation | **PASS** |
| Static Linting | `pnpm lint` | ESLint TypeScript strict type-aware rules (0 errors, 0 warnings) | **PASS** |
| Type Checking | `pnpm typecheck` | TypeScript composite type build across packages & apps | **PASS** |
| Monorepo Coverage | `pnpm test:coverage` | 18 suites, 78 tests, 100% statement/branch/function/line coverage | **PASS** |
| Leak Detection | `test:open-handles` | Monorepo and API tests with `--detectOpenHandles --forceExit=false` | **PASS** |
| Real Integration (PG18) | `jest database-readiness.e2e-spec.ts` | Real PostgreSQL 18 Testcontainer: healthy, 503 outage, redaction | **PASS** |
| Compiled API Smoke | `pnpm test:smoke:api` | Compiled process healthy, outage, SIGTERM, bootstrap failure drill | **PASS** |
| Quick CI Gate | `pnpm ci:quick` | Governance, format, DB client generation, lint, typecheck | **PASS** |
| Deep CI Gate | `pnpm ci:deep` | DB generate, 100% coverage with Testcontainers, build, smoke, budget | **PASS** |
| Full Sequential Gate | `pnpm check` | End-to-end `ci:full` gate | **PASS** |
