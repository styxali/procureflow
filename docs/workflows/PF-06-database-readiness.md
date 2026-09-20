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
