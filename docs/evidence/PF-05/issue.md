# Issue #13 — Establish PostgreSQL 18 database foundation

https://github.com/styxali/procureflow/issues/13

# Establish PostgreSQL 18 database foundation

## Outcome
Establish ProcureFlow durable database authority on PostgreSQL 18 with reviewed migrations, separated runtime/migration roles and connection paths, PgBouncer transaction pooling, explicit connection budgets, MVCC/autovacuum/WAL operational baselines, and disposable real-PostgreSQL integration proof.

## Included
- PostgreSQL 18
- Prisma 7 and pg adapter
- PgBouncer transaction pooling
- direct migration/admin connection
- pooled runtime connection
- role and ownership separation
- connection-budget contract
- MVCC, autovacuum, ANALYZE and freeze diagnostics
- WAL and checkpoint diagnostics
- reviewed Organization migration
- Testcontainers integration proof
- PostgreSQL constraint and failure proof
- Deep CI integration

## Non-goals
- API database wiring or readiness
- RLS or tenant request context
- Redis, RabbitMQ, outbox or inbox
- Azure PostgreSQL deployment
- production HA, failover or replicas
- backup/PITR restore drill
- production workload tuning

## Authority
PostgreSQL owns durable state and database constraints. Runtime application identity must not own schema objects or DDL authority. Repository maintainer owns Git and GitHub operations.
