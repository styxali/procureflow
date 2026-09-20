# ProcureFlow PF-05 — PostgreSQL 18 Foundation, PgBouncer, Prisma, Reviewed Migrations, and Testcontainers

## Complete issue-to-merge workflow for database authority, roles, pooling, MVCC/autovacuum/WAL baselines, migration ownership, disposable integration databases, constraint proof, CI, risk and failure-mode review, and evidence

**Project ID:** PF-05
**Intended PR title:** `feat(database): establish PostgreSQL 18 foundation`
**Canonical branch shape:** `feat/<issue>-postgresql-18-foundation`
**Risk:** authoritative-data / schema-migration / connection-budget / pooling / integration-infrastructure
**Depends on:** PF-01 through PF-04 plus CI runtime refresh merged and post-merge verified

> PF-05 is the first ProcureFlow slice where durable state exists. PostgreSQL becomes an authority boundary, not just a dependency. The goal is not merely to make Prisma insert a row; it is to establish a database foundation that can explain and prove ownership, roles, direct-vs-pooled connectivity, connection budgets, WAL/checkpoint behavior, MVCC/autovacuum maintenance, reviewed migrations, and disposable real-PostgreSQL verification.

---

# 0. Current baseline

PF-05 begins after:

```text
PF-01 repository governance
PF-02 strict TypeScript/Jest/SWC/ESLint/Prettier baseline
PF-03 NestJS/Express API liveness and compiled-process smoke
PF-04 staged GitHub Actions CI + local act
CI runtime refresh:
  ubuntu-24.04
  actions/checkout v7 immutable SHA
  pnpm/setup v2 immutable SHA
  actions/setup-node v7 immutable SHA
```

PF-05 may rely on:

```text
Node 24.18.0
pnpm 11.15.1
pnpm ci:quick
pnpm ci:deep
pnpm ci:full
pnpm act:*
GitHub-hosted ubuntu-24.04
maintainer-owned Git/GitHub operations
repository verifier
```

PF-05 must not assume:

```text
API database wiring
NestJS Prisma provider
/health/ready
repository/application service layer
tenant request context
RLS
RabbitMQ
Redis
outbox/inbox
OpenTelemetry
Azure PostgreSQL
production secrets
production traffic
backup/restore proof
HA/failover
read replicas
```

---

# 1. Version lock

Execution-time verification is mandatory before implementation.

Target baseline as of 2026-09-19:

```text
PostgreSQL           18.6
Docker image         postgres:18.6-bookworm
Prisma CLI           7.10.0
@prisma/client       7.10.0
@prisma/adapter-pg   7.10.0
pg                   8.23.0
@types/pg            8.23.1
@testcontainers/postgresql 12.1.0
PgBouncer upstream   1.25.2
Node                 24.18.0
pnpm                 11.15.1
```

Do not silently jump to Prisma 8 while it remains pre-GA/RC.

Do not silently fall back from PostgreSQL 18.6 to an older patch.

Before implementation, verify package versions and image availability against upstream/current registries.

---

# 2. PostgreSQL 18 Docker storage rule

PostgreSQL 18 changed the official image storage layout.

For PG18:

```text
PGDATA=/var/lib/postgresql/18/docker
VOLUME=/var/lib/postgresql
```

Local Compose must mount the named data volume at:

```text
/var/lib/postgresql
```

Do not copy older examples that mount only:

```text
/var/lib/postgresql/data
```

The repository verifier should detect the wrong legacy mount in the authoritative Compose file.

---

# 3. North-star authority model

## PostgreSQL owns

```text
durable rows
primary keys
NOT NULL constraints
unique constraints
foreign keys when introduced
role/privilege enforcement
physical schema created by committed migrations
migration application state
transaction semantics
MVCC visibility
WAL-backed durability
```

## Prisma owns

```text
schema/client mapping
generated TypeScript client
query API
known ORM error mapping
migration CLI tooling
```

Prisma does not replace PostgreSQL constraints.

## PgBouncer owns

```text
runtime client admission
transaction-pool multiplexing
bounded server connection pool
queueing when server-pool capacity is exhausted
```

PgBouncer does not own schema changes or migrations.

## node-postgres pool owns

```text
per-process client pool toward the runtime DATABASE_URL
connection acquisition timeout
idle client lifecycle
bounded per-process concurrency
```

The application-side pool must not be sized independently of PgBouncer/PostgreSQL budgets.

## @procureflow/database owns

```text
Prisma schema
Prisma config
migration history
generated-client boundary
runtime client/pool factory
direct/admin SQL helper for tests/diagnostics
database integration tests
database package scripts
```

## Docker Compose owns

```text
persistent developer-local PostgreSQL + PgBouncer lifecycle
```

## Testcontainers owns

```text
disposable PostgreSQL lifecycle for automated proof
```

Where feasible, PF-05 also proves the pooled path through a disposable PgBouncer sidecar/container. If Testcontainers networking makes this path materially fragile under local act, the direct PostgreSQL integration path remains mandatory and PgBouncer proof may use Compose plus a focused CI-compatible smoke. Any such limitation must be documented, not hidden.

---

# 4. Scope

## In scope

PF-05 adds:

```text
PostgreSQL 18.6 compatibility target
exact PostgreSQL patch tag and resolved image identity evidence
PG18 storage-layout correctness
persistent local Compose PostgreSQL
PgBouncer 1.25.2 local runtime path
separate direct migration/admin path
separate pooled runtime path
SCRAM authentication locally
role separation
connection-budget contract
PostgreSQL configuration baseline
memory-setting rationale
statement/lock/idle transaction timeouts
MVCC/autovacuum/analyze/freeze documentation and diagnostics
WAL/checkpoint configuration rationale and diagnostics
@procureflow/database
Prisma 7.10.0
@prisma/adapter-pg 7.10.0
pg 8.23.0
Testcontainers 12.1.0
Organization schema
first reviewed migration
PostgreSQL constraint proof
Prisma P2002 proof
native SQLSTATE 23505 proof
migration deploy/status proof
migration-history guardrails
pooling smoke/failure proof
connection cleanup/open-handle proof
database operational inspection scripts
Deep CI integration
local act verification
hosted manual Full verification
risk and failure-mode review
evidence
```

## Explicitly out of scope

PF-05 does not add:

```text
API import of @procureflow/database
NestJS database provider lifecycle
/health/ready
organization HTTP endpoint
business repository/service layer
users/memberships/invitations
RLS
tenant context propagation
Redis
RabbitMQ
outbox/inbox
idempotency tables
audit event model
OpenTelemetry
Azure PostgreSQL provisioning
TLS production policy
HA/failover
replication/read routing
production load tuning
PITR implementation
backup/restore drill
zero-downtime expand/contract exercise
large-table backfill framework
```

WAL/autovacuum/pooling configuration is in scope as a foundation. Production recovery and HA proof remains later work.

---

# 5. First durable object

Persist:

```text
Organization
```

Initial database shape:

```text
organizations
├── id          UUID PRIMARY KEY
├── slug        VARCHAR(63) NOT NULL UNIQUE
├── name        VARCHAR(200) NOT NULL
├── created_at  TIMESTAMPTZ(6) NOT NULL
└── updated_at  TIMESTAMPTZ(6) NOT NULL
```

This PR proves create/read/uniqueness only.

No tenant child relations, lifecycle state machine, soft delete, aggregate version, event metadata, or HTTP contract yet.

---

# 6. UUID decision

Prefer PostgreSQL 18 native UUIDv7 for the first database-owned identifier default if the final Prisma 7.10.0 migration/client mapping can represent the column without pretending Prisma itself generates the value.

Desired SQL direction:

```sql
id uuid PRIMARY KEY DEFAULT uuidv7()
```

If Prisma schema syntax cannot faithfully model this default without unsupported/raw mapping ambiguity, use explicit SQL migration ownership and document the Prisma representation.

Do not silently fall back to ORM-only UUID generation without recording the authority decision.

The invariant is:

> arbitrary SQL and Prisma writes receive the same database-owned primary-key default where practical.

---

# 7. Role model

Local bootstrap may begin with the image bootstrap superuser only to create the actual ProcureFlow roles.

Required roles:

```text
procureflow_owner
  NOLOGIN
  owns database/schema/tables/functions

procureflow_migrator
  LOGIN
  can SET ROLE procureflow_owner or otherwise has deliberately-scoped DDL authority
  used by DIRECT_DATABASE_URL for Prisma CLI/migrations

procureflow_app
  LOGIN
  no CREATEDB
  no CREATEROLE
  no SUPERUSER
  no BYPASSRLS
  no table ownership
  runtime DML privileges only on application schema objects

procureflow_observer
  optional LOGIN/NOLOGIN split
  read-only diagnostic role if needed for local scripts
```

Do not let `procureflow_app` own migrated tables.

Do not use the bootstrap `postgres` superuser as the normal app runtime identity.

Role creation must be idempotent for local initialization or reset-safe by construction.

Passwords are local synthetic values supplied through ignored environment/config; do not commit real credentials.

Use SCRAM-SHA-256 for host authentication.

---

# 8. Database and schema ownership

Preferred structure:

```text
database: procureflow
schema:   public initially, unless implementation review demonstrates a clear benefit to a dedicated app schema
owner:    procureflow_owner
runtime:  procureflow_app
migrator: procureflow_migrator
```

If `public` is retained, revoke inappropriate CREATE privileges from PUBLIC and grant only what is needed.

PF-05 must prove runtime cannot perform DDL such as CREATE TABLE in the application schema.

---

# 9. Direct vs pooled connection contract

Use two explicit connection paths.

## Direct path

Environment key:

```text
DIRECT_DATABASE_URL
```

Purpose:

```text
Prisma CLI
migrate dev
migrate deploy
migrate status
schema inspection
administrative proof
```

Route:

```text
Prisma CLI / admin tool -> PostgreSQL :5432
```

## Runtime pooled path

Environment key:

```text
DATABASE_URL
```

Purpose:

```text
Prisma Client runtime queries
application database access
runtime integration proof
```

Route:

```text
Prisma Client -> @prisma/adapter-pg -> pg Pool -> PgBouncer :6432 -> PostgreSQL :5432
```

Prisma CLI must not migrate through PgBouncer.

For PgBouncer 1.25.2, do not add legacy `?pgbouncer=true` unless current Prisma behavior explicitly requires it for the chosen adapter/config. Prisma documentation says the flag is not recommended for PgBouncer >=1.21.0.

---

# 10. PgBouncer mode and prepared statements

Required:

```ini
pool_mode = transaction
```

Also configure:

```ini
max_prepared_statements > 0
```

This preserves reliable Prisma/PgBouncer prepared-statement behavior with current PgBouncer.

Do not use session pooling merely to make tests easier.

Do not use statement pooling.

---

# 11. Connection-budget contract

Do not choose connection counts independently.

The repository must document this inequality:

```text
PostgreSQL max_connections
  > superuser_reserved_connections
  + reserved_connections
  + migrator/admin direct allowance
  + PgBouncer server-pool ceiling across all ProcureFlow databases/users
  + operational safety margin
```

And per application deployment:

```text
sum(pg.Pool.max across all app processes)
  <= PgBouncer max_client_conn admission budget
```

while:

```text
PgBouncer server connections
  << max_client_conn
```

because client multiplexing is the point of transaction pooling.

## Local development baseline

Use an explicit, conservative local baseline subject to implementation-time validation:

```text
PostgreSQL max_connections           = 60
superuser_reserved_connections       = 3
reserved_connections                 = 2

PgBouncer max_client_conn            = 100
PgBouncer default_pool_size          = 15
PgBouncer min_pool_size              = 2
PgBouncer reserve_pool_size          = 5
PgBouncer reserve_pool_timeout       = 3s

node-postgres Pool.max               = 10
node-postgres min                    = 0
connectionTimeoutMillis              = 3000
idleTimeoutMillis                    = 10000
maxLifetimeSeconds                   = 300
```

These are local/test engineering defaults, not production capacity claims.

The implementation must explain how they fit the budget and make the settings easy to override without editing source.

PF-05 should include a small executable/assertion script that validates the declared budget relationships from configuration.

---

# 12. PgBouncer operational timeouts

Use explicit local defaults, validated against current PgBouncer syntax:

```text
query_wait_timeout
server_connect_timeout
server_login_retry
server_idle_timeout
client_idle_timeout
idle_transaction_timeout if supported/appropriate
```

Avoid silently infinite queueing.

A pool acquisition/queue timeout must fail visibly rather than hang forever.

Do not set aggressive low values that make normal local migrations/tests flaky.

---

# 13. PostgreSQL memory baseline

Do not pretend one memory configuration fits production.

Commit a local-development baseline with comments and a production-sizing guide.

Rules:

```text
shared_buffers
  starts from a fraction of server/container memory, not a random absolute copied from a blog

work_mem
  is per operation and can multiply per query and connection

maintenance_work_mem
  is separate and may be multiplied by autovacuum workers when used indirectly via autovacuum_work_mem defaults
```

For a dedicated production server, PostgreSQL documents 25% of RAM as a reasonable starting point for `shared_buffers`, with larger values requiring careful validation.

PF-05 may keep upstream defaults for some memory settings in local development if changing them adds no proof value.

The important contract is explicit rationale and diagnostics, not synthetic tuning theater.

---

# 14. Query and lock timeout baseline

Local/server configuration should make pathological sessions observable and bounded without crippling normal development.

Candidate baseline subject to validation:

```text
statement_timeout                 = 30s
lock_timeout                      = 5s
idle_in_transaction_session_timeout = 60s
```

Do not set `statement_timeout` so low that migration creation/deploy becomes unreliable.

Migration/admin connections may override timeout policy deliberately when required, with evidence.

---

# 15. MVCC and vacuum contract

PF-05 must explicitly document:

```text
MVCC row versions
UPDATE/DELETE creating dead tuples
VACUUM making dead space reusable
ANALYZE refreshing planner statistics
visibility map
freeze
transaction-ID wraparound
anti-wraparound autovacuum
why VACUUM FULL is not routine maintenance
```

Autovacuum remains enabled.

Do not disable autovacuum for speed.

Do not claim one global scale factor is optimal for all future tables.

Use PostgreSQL 18 defaults as the starting point unless a focused local proof justifies a change.

The Organization table may remain on global defaults initially.

Future high-churn/large tables can receive per-table autovacuum storage parameters when real behavior exists.

---

# 16. Vacuum diagnostics

Add repository-owned diagnostic commands/scripts for at least:

```text
pnpm db:vacuum:status
```

Report useful fields from:

```text
pg_stat_user_tables
pg_stat_progress_vacuum
pg_stat_activity
pg_class relfrozenxid age
```

Include:

```text
live tuples
dead tuples
last vacuum
last autovacuum
last analyze
last autoanalyze
vacuum/analyze counters
freeze age indicators
currently-running vacuum progress
```

The script must not expose credentials.

PF-05 should include a small deterministic churn drill:

```text
insert rows
update/delete a bounded set
observe dead-tuple statistics where timing allows
run VACUUM (ANALYZE)
record before/after diagnostics
```

Because statistics are eventually consistent, the test must not rely on brittle exact dead-tuple counts.

---

# 17. WAL and checkpoint contract

PF-05 must document:

```text
WAL is durability/recovery history, not an application event log
checkpoints bound crash-recovery work
more frequent checkpoints can increase I/O
larger WAL/checkpoint intervals trade storage/recovery characteristics
full_page_writes/fsync/synchronous_commit are durability controls
```

For this durable baseline:

```text
fsync = on
full_page_writes = on
synchronous_commit = on
wal_level = replica
```

Do not use non-durable shortcuts in normal local/CI persistence proof.

Keep PostgreSQL defaults for `checkpoint_timeout`, `checkpoint_completion_target`, `min_wal_size`, and `max_wal_size` unless the local container baseline has a documented reason to change them.

If changed, capture the exact values and rationale.

---

# 18. WAL/checkpoint diagnostics

Add:

```text
pnpm db:wal:status
```

Report relevant fields from:

```text
pg_stat_wal
pg_stat_checkpointer or PG18 equivalent
pg_stat_bgwriter where still relevant
pg_settings for WAL/checkpoint parameters
```

Do not reset shared statistics automatically.

Diagnostics are observational by default.

---

# 19. Connection and pool diagnostics

Add:

```text
pnpm db:connections
pnpm db:pool:status
```

PostgreSQL side should report bounded, sanitized data from:

```text
pg_stat_activity
pg_settings max_connections
reserved_connections
superuser_reserved_connections
```

PgBouncer side should use the admin console to query:

```text
SHOW POOLS;
SHOW STATS;
SHOW CLIENTS;
SHOW SERVERS;
SHOW CONFIG;
```

Scripts must redact/suppress passwords and connection strings.

---

# 20. Local Compose topology

Target topology:

```text
host
  |
  +-- localhost:54320 -> PostgreSQL 18.6 :5432   [direct/admin]
  |
  +-- localhost:64320 -> PgBouncer 1.25.2 :6432 [runtime pooled]

Compose network
  pgbouncer -> postgres:5432
```

Avoid binding local PostgreSQL to host port 5432 to reduce collisions with developer installations.

Exact ports may be adjusted if current repository conventions already reserve them.

Use health checks for both services.

PgBouncer readiness must depend on PostgreSQL health, not merely container start order.

---

# 21. PostgreSQL image and PgBouncer image identity

Before implementation:

```bash
docker manifest inspect postgres:18.6-bookworm >/dev/null
docker pull postgres:18.6-bookworm
docker run --rm postgres:18.6-bookworm postgres --version
```

Record resolved RepoDigests.

For PgBouncer, verify exact `1.25.2` image availability and record its resolved identity.

Do not use `latest` or moving minor tags in authoritative Compose.

If using `pgbouncer/pgbouncer`, pin an immutable exact release or exact dated build and document that the container image project is not the PostgreSQL project's official image distribution.

---

# 22. Authentication

Local PostgreSQL:

```text
host auth = scram-sha-256
password_encryption = scram-sha-256
```

PgBouncer:

```text
auth_type = scram-sha-256
```

Do not commit plaintext production credentials.

Local synthetic credentials may exist only in ignored `.env`-style files or explicitly synthetic test fixtures that cannot be mistaken for real credentials.

Prefer generated/configured auth files over hand-maintained duplicated passwords where practical.

---

# 23. Prisma 7 config

Use Prisma 7 configuration semantics.

`schema.prisma` contains provider/generator/model mapping, not connection URLs.

`prisma.config.ts` points CLI/migration tooling at the direct connection:

```ts
import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: env("DIRECT_DATABASE_URL"),
  },
});
```

Runtime client factory uses `DATABASE_URL` through `@prisma/adapter-pg`.

Do not use removed Prisma 7 `directUrl` config fields.

---

# 24. Prisma generated client

Use:

```prisma
generator client {
  provider = "prisma-client"
  output   = "../src/generated/prisma"
}
```

Add only additional generator settings that current Prisma 7.10.0 actually requires for this repo's module format.

Generated source is derived and ignored.

Verifier must fail if generated client output is accidentally tracked.

---

# 25. Runtime client factory

`@procureflow/database` should expose an explicit factory rather than a hidden global singleton.

Conceptual API:

```text
createDatabaseClient(config)
  -> constructs pg Pool with bounded settings
  -> constructs PrismaPg adapter over the intended runtime connection path
  -> constructs PrismaClient
  -> returns client plus explicit close/dispose lifecycle
```

The exact PrismaPg constructor must follow current 7.10.0 API.

Tests prove resources close and Jest exits without `--forceExit`.

---

# 26. Migration authority

Committed migration history:

```text
packages/database/prisma/migrations/
```

Rules:

```text
schema.prisma describes intended mapping
reviewed migration.sql describes actual transition
PostgreSQL owns actual state
_prisma_migrations records application history
```

Persistent/shared environments must not use `prisma db push`.

Verifier should reject executable scripts that use `prisma db push`.

Migration creation may use `migrate dev` against the direct local database.

CI/test/deployment uses `migrate deploy` against a fresh direct database connection.

After a migration is merged, corrections use a new forward migration rather than rewriting history.

---

# 27. RED/GREEN sequence

Required teaching sequence:

```text
1. database package/tooling exists
2. Prisma schema describes Organization
3. no migration has created organizations yet
4. disposable PostgreSQL starts
5. migration deploy has no Organization migration
6. focused RED test proves organizations table is absent
7. generate/review first migration
8. apply committed migration to fresh PostgreSQL
9. GREEN create/read via pooled runtime path
10. duplicate slug rejected via Prisma P2002
11. duplicate slug rejected natively via SQLSTATE 23505
12. app runtime role cannot perform DDL
13. direct migrator can deploy migration
14. resources close cleanly
```

Do not fake RED with an invalid URL or missing generated client.

The RED must prove the schema object itself is absent.

---

# 28. Testcontainers strategy

Mandatory disposable PostgreSQL proof:

```text
PostgreSQLContainer postgres:18.6-bookworm
  -> wait healthy
  -> direct migrator URL
  -> committed migrations deploy
  -> runtime client proof
  -> native pg proof
  -> cleanup
```

Preferred additional proof:

```text
PgBouncer disposable container on shared Testcontainers network
  -> transaction pool
  -> runtime DATABASE_URL
  -> prepared-statement-compatible Prisma query path
```

If local `act` networking makes the sidecar proof unreliable, do not weaken the core database proof. Document the limitation and use a bounded Compose/runtime pool smoke in the appropriate gate.

Testcontainers must never connect to the developer's persistent Compose database.

---

# 29. First persistence contract

Prove:

```text
fresh disposable PostgreSQL 18.6
-> roles/database/schema initialized as required
-> committed migration deployed using direct path
-> runtime client connects through intended runtime path
-> organization inserted
-> organization retrieved
-> fields match
-> duplicate slug rejected by Prisma
-> duplicate slug rejected by native PostgreSQL
-> runtime role cannot DDL
-> Prisma disconnected
-> pg pool ended
-> PgBouncer test resource stopped if used
-> PostgreSQL container stopped
```

---

# 30. Failure cases

PF-05 must reason about and prove a useful subset of:

```text
Docker unavailable
PostgreSQL image unavailable
PgBouncer image unavailable
PostgreSQL startup timeout
PgBouncer cannot connect upstream
local direct port collision
local pooled port collision
invalid DIRECT_DATABASE_URL
invalid DATABASE_URL
wrong password/role
runtime role attempts DDL
Prisma version mismatch
generated client absent
migration directory absent
migration SQL absent
migration deploy failure
schema/migration drift
duplicate slug
pool acquisition timeout
PgBouncer queue timeout
PostgreSQL unavailable behind PgBouncer
client/pool not closed
container not stopped
act/Testcontainers networking difference
migration rewritten after merge
legacy PG17 data-volume mount accidentally used
```

Connection-pool exhaustion should be tested in a bounded deterministic way, not via uncontrolled load.

---

# 31. Database operational commands

Root or database package scripts should expose coherent commands, names adjusted to repo conventions:

```text
db:up
db:down
db:reset
db:logs
db:wait
db:validate
db:generate
db:migrate:dev
db:migrate:deploy
db:migrate:status
db:connections
db:pool:status
db:vacuum:status
db:wal:status
db:config:show
db:budget:check
```

No command prints connection strings containing passwords.

`db:reset` must be explicit/destructive and local-only.

---

# 32. PostgreSQL config files

Prefer repository-owned configuration under:

```text
infra/postgres/
  postgresql.conf
  pg_hba.conf
  init/

infra/pgbouncer/
  pgbouncer.ini
  userlist.txt.template or generated auth material
```

Do not create a fake production config.

Label the committed PostgreSQL/PgBouncer settings as local/reference baseline unless they are truly environment-independent invariants.

---

# 33. PostgreSQL config invariants

Verifier should ensure authoritative local config does not disable durability:

Reject in committed normal config:

```text
fsync = off
full_page_writes = off
```

Reject:

```text
autovacuum = off
```

Require explicit:

```text
password_encryption = scram-sha-256
```

Require explicit/verified PG18 data mount semantics in Compose.

Do not overfit verifier to whitespace/comments; parse enough to fail closed on obvious regressions.

---

# 34. PgBouncer config invariants

Verifier should require:

```text
pool_mode = transaction
auth_type = scram-sha-256
max_prepared_statements > 0
```

Reject:

```text
pool_mode = statement
pool_mode = session
```

for the authoritative runtime configuration unless a future ADR changes the design.

Require exact image tag, not `latest`.

---

# 35. Connection budget verification

Create a small deterministic script/test that reads declared local baseline settings and fails if:

```text
reserved + PgBouncer server pool budget >= PostgreSQL max_connections
app pg.Pool.max <= 0
PgBouncer max_client_conn < app pool max
reserve values are negative
runtime pool is unbounded/missing
```

The script proves arithmetic/config coherence, not production capacity.

---

# 36. Security boundaries

PF-05 must prove:

```text
runtime role is not owner
runtime role cannot create/drop tables
runtime role is not superuser
runtime role cannot create roles/databases
migrator is distinct from runtime
password auth uses SCRAM
secrets are not committed
logs/evidence redact URLs/passwords
```

RLS is explicitly deferred.

Do not grant `BYPASSRLS` to the runtime role merely because RLS is not present yet.

---

# 37. SQL migration review

The first migration review must inspect actual SQL for:

```text
schema/table ownership
default UUID behavior
column types
NOT NULL
unique constraint/index
TIMESTAMPTZ precision
default timestamps
unexpected grants
unexpected extensions
unexpected casts
unexpected destructive statements
```

The migration becomes evidence, not generated noise.

---

# 38. `updated_at` authority

Choose one clear authority.

If Prisma `@updatedAt` controls `updated_at`, raw SQL writers do not automatically receive that behavior.

For a stronger database foundation, prefer a database trigger/function only if the team deliberately wants database-owned update timestamps for all writers.

PF-05 must decide and document this; do not accidentally claim database ownership if Prisma alone updates the field.

Because this is the first table, database-owned timestamp behavior is acceptable if implemented with simple reviewed SQL and tested natively.

---

# 39. PostgreSQL 18-specific proof

Record:

```text
SHOW server_version;
SHOW data_directory;
SHOW wal_level;
SHOW fsync;
SHOW full_page_writes;
SHOW synchronous_commit;
SHOW autovacuum;
SHOW max_connections;
SHOW reserved_connections;
SHOW superuser_reserved_connections;
```

Evidence must demonstrate the runtime is actually PostgreSQL 18.6 and uses the expected PG18 data layout.

---

# 40. Deep CI integration

Extend `ci:deep` rather than create a second authoritative CI workflow.

Target order:

```text
existing test:coverage
existing build
existing API compiled smoke
PF-05 database integration
PF-05 migration/history checks
PF-05 connection-budget/config verifier
```

Reuse existing infrastructure.

Do not duplicate PF-03 smoke.

GitHub-hosted `ubuntu-24.04` Docker/Testcontainers is authoritative remote proof.

Azure self-hosted runner remains off.

---

# 41. `act` boundary

Run full local `act` proof.

If Docker-in-Docker/networking differences require flags/mappings, keep them in repository-owned `scripts/ci/run-act.sh` with documented rationale.

Do not contort production/runtime architecture merely to satisfy `act` emulation.

GitHub-hosted CI remains independent proof.

---

# 42. Evidence tree

Use:

```text
docs/evidence/PF-05/
├── metadata.md
├── before.md
├── issue.md
├── version-research.md
├── postgres-image.md
├── pgbouncer-image.md
├── architecture.md
├── connection-budget.md
├── role-proof.txt
├── config-baseline.md
├── red-integration-output.txt
├── migration-review.md
├── green-integration-output.txt
├── postgres-constraint-output.txt
├── runtime-role-negative-output.txt
├── pool-proof.txt
├── pool-failure-output.txt
├── vacuum-proof.txt
├── wal-status-output.txt
├── migration-deploy-output.txt
├── migration-status-output.txt
├── open-handles-output.txt
├── negative-migration-history-output.txt
├── ci-full-output.txt
├── act-full-output.txt
├── hosted-full.md
├── review-findings.md
├── finding-resolution.md
├── pr-description.md
└── limitations.md
```

Evidence records facts only.

Do not fabricate production, HA, backup, RLS, or load evidence.

---

# 43. Documentation

Create/update:

```text
packages/database/README.md
docs/adr/0005-establish-postgresql-18-foundation.md
docs/guides/database-development.md
docs/guides/postgresql-operations-baseline.md
README.md
```

README only claims implemented capabilities after they exist.

The operational guide explains:

```text
direct vs pooled URLs
role model
connection-budget math
PgBouncer transaction pooling
MVCC/vacuum basics
WAL/checkpoint basics
local diagnostic commands
what is deliberately not production-proven yet
```

---

# 44. ADR-0005 required decisions

Record:

```text
why PostgreSQL 18.6
why PostgreSQL is authority
why Prisma 7.10.0
why @prisma/adapter-pg
why PgBouncer transaction pooling
why direct migration URL differs from runtime URL
role/ownership model
connection-budget philosophy
why autovacuum stays enabled
why durability settings stay enabled
why HA/PITR/restore remain separate proof
```

---

# 45. Issue contract

Issue title:

```text
Establish PostgreSQL 18 database foundation
```

Outcome:

```text
ProcureFlow has an authoritative PostgreSQL 18 foundation with reviewed migrations,
separate migration/runtime roles and connection paths, PgBouncer transaction pooling,
explicit connection budgets, MVCC/autovacuum/WAL operational baselines, and disposable
real-PostgreSQL integration proof.
```

Non-goals must list all deferred API/RLS/HA/backup/production concerns.

---

# 46. Draft PR contract

PR title:

```text
feat(database): establish PostgreSQL 18 foundation
```

PR body uses:

```text
Refs #<actual issue number>
```

Never `Closes` because issue closure occurs after post-merge verification.

---

# 47. Implementation authority boundaries

Automation may:

```text
read/write repository files
run package/test/docker/compose/act commands
perform version/image inspection
capture evidence
```

Automation must not:

```text
git
gh
hub
mutate .git
merge
close issues
push
```

Maintainer owns Git/GitHub.

---

# 48. Implementation sequence

One substantial implementation pass should follow this logical order:

```text
A. inspect current repository and current upstream compatibility
B. reconcile this PF-05 workflow against actual tool versions
C. create infra/postgres + infra/pgbouncer
D. establish role/bootstrap/auth model
E. create @procureflow/database
F. configure Prisma direct CLI path and runtime pooled path
G. define Organization schema without migration
H. create real RED disposable PostgreSQL proof
I. generate/review first migration
J. create GREEN direct + pooled persistence proof
K. prove P2002 / SQLSTATE 23505
L. prove runtime-role DDL denial
M. prove connection-budget/config invariants
N. add vacuum/WAL/pool diagnostics and bounded drills
O. add migration-history guardrails
P. extend ci:deep
Q. run local + act verification
R. risk and failure-mode review
S. resolve accepted findings
T. capture evidence
```

Execute as one coherent implementation pass without unnecessary review interruptions.

---

# 49. Required tests

At minimum:

```text
unit/config:
  connection-budget arithmetic
  config parsing
  redaction behavior

integration:
  fresh PG18 container
  migration deploy
  Organization create/read
  P2002 duplicate
  native 23505 duplicate
  runtime role cannot DDL
  direct migration role can migrate
  runtime connection path through PgBouncer where practical
  pool connection acquisition/cleanup
  bounded pool timeout/failure
  migration status
  empty-database deploy
  open-handle cleanliness

repository verifier:
  migration history exists
  generated client ignored
  db push prohibited in scripts
  PG18 volume path correct
  mutable image tags rejected in authoritative DB Compose
  autovacuum not disabled
  durability not disabled
  PgBouncer transaction mode required
  runtime/migrator URL separation documented/configured
```

---

# 50. Bounded pool failure drill

Create a deterministic failure test that does not require load generation.

Example concept:

```text
Pool.max = small bounded number in test
hold all checked-out clients
attempt one additional acquisition
assert connection acquisition timeout / queue timeout
release clients
assert pool recovers
```

Where PgBouncer behavior is being tested, similarly use a tiny test-only server pool and bounded wait.

Never use huge connection counts merely to make the test dramatic.

---

# 51. Vacuum drill

A bounded educational/integration drill should:

```text
create disposable test relation or use isolated fixture
insert N rows
update/delete subset
ANALYZE
capture pg_stat_user_tables observation
VACUUM (ANALYZE)
capture follow-up observation
show vacuum/analyze timestamps/counters progress without brittle exact dead-tuple assertions
```

Do not run VACUUM FULL.

Do not tune production autovacuum parameters from this tiny synthetic drill.

---

# 52. WAL drill

A bounded WAL proof should:

```text
record pg_stat_wal baseline
perform a small committed write workload
record later pg_stat_wal values
prove WAL activity increased
record durability settings
```

Do not call this a backup or PITR proof.

Do not reset shared stats merely to make arithmetic easier unless test isolation makes it safe and explicit.

---

# 53. Configuration precedence

Document where each setting comes from:

```text
PostgreSQL server config
PostgreSQL role/database ALTER settings if any
PgBouncer config
node-postgres Pool config
Prisma adapter config
application environment
```

Avoid defining the same timeout in five places without explaining which failure each layer controls.

---

# 54. Environment variables

Expected local/runtime variables may include:

```text
DIRECT_DATABASE_URL
DATABASE_URL
DATABASE_POOL_MAX
DATABASE_POOL_MIN
DATABASE_POOL_CONNECTION_TIMEOUT_MS
DATABASE_POOL_IDLE_TIMEOUT_MS
DATABASE_POOL_MAX_LIFETIME_SECONDS
```

Compose bootstrap variables may include synthetic local-only role passwords but must remain ignored and clearly non-production.

Do not expose passwords through root scripts that echo their values.

---

# 55. Naming and connection strings

Use standard PostgreSQL URLs.

Do not bake secrets into committed files.

Documentation examples use placeholders or clearly synthetic values.

Do not persist actual local passwords into evidence.

---

# 56. Migration drift / history checks

Repository verifier should ensure:

```text
at least one committed migration once schema requires it
migration.sql exists
migration directories are source-controlled
migration SQL cannot be casually modified on main without detection strategy/evidence
```

PF-05 should include a controlled negative migration-history proof appropriate to current repository capabilities.

Do not invent a cryptographic migration registry unless its maintenance cost is justified; a checksum manifest is acceptable if simple and verifier-owned.

---

# 57. Post-merge immutability

Before merge:

```text
migration SQL may be corrected while the branch is unshared
```

After merge:

```text
old applied migrations are immutable history
changes use forward migrations
```

No automatic down-migration framework is required.

---

# 58. Observability boundary

PF-05 includes operational SQL diagnostics, not an observability platform.

Do not add:

```text
Prometheus
Grafana
OpenTelemetry
Loki
Tempo
```

Diagnostics should be CLI/text evidence for now.

---

# 59. Production boundary

PF-05 establishes production-shaped reasoning but does not claim a production database.

README/PR/evidence must say:

```text
local/reference PostgreSQL 18 + PgBouncer foundation implemented
production HA/recovery/deployment not yet proven
```

---

# 60. Risk and failure-mode review checklist

Before maintainer remote gate, review must explicitly challenge:

```text
1. Is PostgreSQL really 18.6?
2. Is PG18 volume mount correct?
3. Is any moving DB/pgbouncer image tag authoritative?
4. Is runtime using postgres superuser?
5. Does runtime own tables?
6. Can runtime perform DDL?
7. Are migrator and runtime identities distinct?
8. Is SCRAM used?
9. Does Prisma CLI use direct path?
10. Does runtime use pooled path?
11. Is PgBouncer transaction mode?
12. Is max_prepared_statements positive?
13. Are pool budgets arithmetically coherent?
14. Is pg Pool bounded?
15. Can pool acquisition hang forever?
16. Is autovacuum disabled anywhere?
17. Are durability settings weakened?
18. Are WAL/checkpoint claims factual?
19. Are vacuum tests brittle on exact stats?
20. Is migration SQL reviewed?
21. Is db push used in executable scripts?
22. Can duplicate slug bypass PostgreSQL?
23. Does native 23505 proof exist?
24. Does Prisma P2002 proof exist?
25. Are generated clients accidentally committed?
26. Do tests depend on developer Compose state?
27. Do containers/pools leak handles?
28. Does act require undocumented magic?
29. Did API/RLS/HA/backup scope leak in?
30. Does README overclaim production readiness?
31. Does evidence leak credentials?
```

Classify findings:

```text
BLOCKER
IMPORTANT
OPTIONAL
```

Every accepted finding gets a concrete correction and proving command/test.

---

# 61. Final local gate

Expected final local verification includes:

```text
pnpm db:down
pnpm install --frozen-lockfile
pnpm repo:check
pnpm db:validate
pnpm db:generate
pnpm db:budget:check
pnpm --filter @procureflow/database lint
pnpm --filter @procureflow/database typecheck
pnpm --filter @procureflow/database test
pnpm --filter @procureflow/database test:integration
pnpm --filter @procureflow/database test:integration:open-handles
pnpm --filter @procureflow/database build
pnpm ci:full
pnpm act:full
git diff --check   # pre-commit check executed by maintainer
```

Exact script names may be reconciled to implementation as long as the contract remains.

---

# 62. Hosted gates

Before merge:

```text
Draft PR -> Quick/Deep skipped
Ready PR -> Quick PASS / Deep skipped
manual workflow_dispatch full -> Quick PASS then Deep PASS including Testcontainers
```

After merge:

```text
main -> Quick PASS then Deep PASS
```

Post-merge local proof repeats database integration on a clean disposable database.

Issue closes only after post-merge proof.

---

# 63. Evidence hygiene

Search for accidental secrets before final release gate.

Do not persist:

```text
real DATABASE_URL
real DIRECT_DATABASE_URL
real passwords
tokens
cloud secrets
personal database credentials
```

Synthetic local-only values are acceptable only when unmistakably labeled synthetic.

---

# 64. Recruiter/interview proof

PF-05 should make these answers inspectable:

```text
Why PostgreSQL 18?
Why not let Prisma own invariants?
Why direct migration URL and pooled runtime URL?
Why PgBouncer transaction mode?
How do you prevent connection explosion?
How do you reserve operational connections?
What does autovacuum actually do under MVCC?
Why is VACUUM FULL not routine maintenance?
What is WAL and what do checkpoints trade off?
How do roles prevent runtime DDL?
How do you prove migrations on a fresh database?
How do you distinguish ORM errors from PostgreSQL SQLSTATEs?
```

---

# 65. Definition of done

PF-05 is done only when:

```text
PostgreSQL 18.6 local/reference foundation exists
PG18 storage semantics are correct
role separation is proven
direct migration path works
PgBouncer runtime path works
connection budget is explicit and checked
Prisma 7.10.0 client works through pg adapter
reviewed first migration is committed
Organization create/read works
unique slug is enforced by PostgreSQL
P2002 and SQLSTATE 23505 are both proven
runtime DDL is denied
vacuum/WAL/pool diagnostics exist
bounded vacuum/WAL/pool drills pass
migration-history guardrails pass
ci:deep includes database proof
act full passes
hosted manual full passes
Ready PR gate passes
main Quick+Deep pass after merge
post-merge local proof passes
Issue closes after evidence
```

---

# 66. Deferred follow-up slices

After PF-05, future slices can independently prove:

```text
NestJS database lifecycle + /health/ready
Organization repository/application service
users/memberships/invitations
tenant context
RLS and fail-closed tenant isolation
optimistic concurrency
audit/outbox/inbox
backup/restore and PITR drill
HA/failover/read replicas
production Azure PostgreSQL deployment
zero-downtime migration choreography
workload-based tuning and capacity tests
```

---

# 67. Final principle

> ProcureFlow does not have a database foundation because a Prisma model exists. It has one when PostgreSQL 18 owns durable state and constraints; migrations use a direct privileged path; runtime traffic uses a bounded pooled path; roles prevent application DDL; connection budgets are coherent; MVCC/autovacuum/WAL behavior is understood and inspectable; and the whole contract is reproducible against fresh disposable PostgreSQL through local and hosted engineering gates.
