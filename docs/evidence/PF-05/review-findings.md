# PF-05 Review Findings

This document records the risk and failure-mode review of the PF-05 implementation, auditing the implementation to identify potential flaws, security boundary escapes, hidden assumptions, or unsupported evidence claims.

---

## Review Checklist (31 Items)

| # | Question | Status | Finding / Evidence Reference |
|---|---|---|---|
| 1 | Is PostgreSQL really 18.6? | **VERIFIED** | `SHOW server_version;` returns `18.6 (Debian 18.6-1.pgdg120+1)`. Pinned image `postgres:18.6-bookworm`. |
| 2 | Is PG18 volume mount correct? | **VERIFIED** | Docker Compose mounts named volume at `/var/lib/postgresql`. PG18 `PGDATA=/var/lib/postgresql/18/docker`. Legacy `/var/lib/postgresql/data` rejected by `scripts/repository/verify.sh`. |
| 3 | Is any moving DB/pgbouncer image tag authoritative? | **VERIFIED** | No moving tags. Exact version-pinned images: `postgres:18.6-bookworm` and `pgbouncer/pgbouncer:1.25.2` with resolved multi-arch digests documented. |
| 4 | Is runtime using postgres superuser? | **VERIFIED** | No. Runtime connects exclusively as `procureflow_app` (LOGIN, non-superuser). |
| 5 | Does runtime own tables? | **VERIFIED** | No. Tables, schemas, and triggers are owned exclusively by `procureflow_owner` (NOLOGIN), proven post-migration via `pg_tables` and `pg_proc` queries. |
| 6 | Can runtime perform DDL? | **VERIFIED** | No. Proven fail-closed via SQLSTATE `42501` for `CREATE TABLE`, `ALTER TABLE`, and `DROP TABLE`. |
| 7 | Are migrator and runtime identities distinct? | **VERIFIED** | Yes. Migrations run as `procureflow_migrator` (with `SET ROLE procureflow_owner`). App runtime runs as `procureflow_app` (DML only). |
| 8 | Is SCRAM used? | **VERIFIED** | Yes. Both PostgreSQL (`pg_hba.conf`) and PgBouncer (`pgbouncer.ini`) enforce `scram-sha-256`. |
| 9 | Does Prisma CLI use direct path? | **VERIFIED** | Yes. `prisma.config.ts` wires datasource URL directly from `DIRECT_DATABASE_URL` targeting port 54320. |
| 10 | Does runtime use pooled path? | **VERIFIED** | Yes. `createDatabaseClient` resolves `DATABASE_URL` routing to PgBouncer port 64320. |
| 11 | Is PgBouncer transaction mode? | **VERIFIED** | Yes. `pool_mode = transaction` enforced in `infra/pgbouncer/pgbouncer.ini` and verified by repository verifier. |
| 12 | Is max_prepared_statements positive? | **VERIFIED** | Yes. Configured to `100` in `pgbouncer.ini` and verified by `verify.sh`. |
| 13 | Are pool budgets arithmetically coherent? | **VERIFIED** | Yes. Dual-budget model separates PgBouncer client admission from PostgreSQL backend slot capacity, modeling database/user server pool multiplicity and withheld reserved slots. Checked via `assertConnectionBudgetValid()` in `pnpm db:budget:check`. |
| 14 | Is pg Pool bounded? | **VERIFIED** | Yes. Default `Pool.max = 10`, `connectionTimeoutMillis = 3000ms`, `idleTimeoutMillis = 10000ms`, `maxLifetimeSeconds = 300s`. |
| 15 | Can pool acquisition hang forever? | **VERIFIED** | No. Deterministically proven in `test/pool-bounded-failure.e2e-spec.ts`; acquisition times out after `connectionTimeoutMillis`. |
| 16 | Is autovacuum disabled anywhere? | **VERIFIED** | No. Autovacuum is active globally. Disabling autovacuum is rejected by `verify.sh`. |
| 17 | Are durability settings weakened? | **VERIFIED** | No. `fsync = on`, `full_page_writes = on`, `synchronous_commit = on`, `wal_level = replica`. Weakening is rejected by `verify.sh`. |
| 18 | Are WAL/checkpoint claims factual? | **VERIFIED** | Yes. Proven via `test/wal-drill.e2e-spec.ts` observing `pg_stat_wal` progression and durability settings. |
| 19 | Are vacuum tests brittle on exact stats? | **VERIFIED** | No. `vacuum-drill.e2e-spec.ts` asserts relational properties, not exact flaky dead-tuple counts. |
| 20 | Is migration SQL reviewed? | **VERIFIED** | Yes. `20260919000000_init_organizations/migration.sql` reviewed and documented in `migration-review.md`. |
| 21 | Is db push used in executable scripts? | **VERIFIED** | No. `prisma db push` is prohibited and rejected by `scripts/repository/verify.sh`. |
| 22 | Can duplicate slug bypass PostgreSQL? | **VERIFIED** | No. Uniqueness is enforced by PostgreSQL index constraint `organizations_slug_key`. |
| 23 | Does native 23505 proof exist? | **VERIFIED** | Yes. Proven in `test/database-persistence.e2e-spec.ts` via raw `pg` client. |
| 24 | Does Prisma P2002 proof exist? | **VERIFIED** | Yes. Proven in `test/database-persistence.e2e-spec.ts` via Prisma Client. |
| 25 | Are generated clients accidentally committed? | **VERIFIED** | No. `src/generated` is explicitly ignored by `.gitignore` and verified by `verify.sh`. |
| 26 | Do tests depend on developer Compose state? | **VERIFIED** | No. All integration tests spin up hermetic disposable PostgreSQL containers via `@testcontainers/postgresql`. |
| 27 | Do containers/pools leak handles? | **VERIFIED** | No. Proven in `test/open-handles.e2e-spec.ts` and verified with `--detectOpenHandles --forceExit=false`. |
| 28 | Does act require undocumented magic? | **VERIFIED** | No. Uses existing repository-owned `scripts/ci/run-act.sh`. |
| 29 | Did API/RLS/HA/backup scope leak in? | **VERIFIED** | No. Zero API imports of `@procureflow/database`. Zero RLS. Zero fake HA claims. |
| 30 | Does README overclaim production readiness? | **VERIFIED** | No. Explicitly marks production Azure provisioning, HA, and backup drills as unimplemented. |
| 31 | Does evidence leak credentials? | **VERIFIED** | No. All scripts and diagnostics redact passwords to `REDACTED`. Auth files use gitignored templates. |

---

## Detailed Findings & Triage

### PF05-REV-001: PostgreSQL 18 `pg_stat_wal` Column Schema Drift
- **Severity:** IMPORTANT
- **Disposition:** ACCEPTED — FIXED IN PASS
- **Description:** `scripts/database/db-diagnostics.mjs` initially attempted to query `wal_write` and `wal_sync` from `pg_stat_wal`. In PostgreSQL 18, those columns were relocated to `pg_stat_io`.
- **Resolution:** Updated `db-diagnostics.mjs` to query PostgreSQL 18 supported fields (`wal_records`, `wal_fpi`, `wal_bytes`, `wal_buffers_full`, `stats_reset`).

### PF05-REV-002: Parallel Docker Container Thrashing under macOS Test Execution
- **Severity:** IMPORTANT
- **Disposition:** ACCEPTED — FIXED IN PASS
- **Description:** Running 6 Testcontainers suites concurrently under Jest's default multi-process runner led to container resource contention and intermittent backend stat flush delays.
- **Resolution:** Updated `test:coverage` and database integration scripts to run with `--runInBand` so disposable containers start and stop deterministically in sequence. Added `SELECT pg_stat_force_next_flush();` in WAL drill to guarantee backend stats buffer flush.

### PF05-REV-003: TypeScript Strictness with `expect.toMatchObject`
- **Severity:** IMPORTANT
- **Disposition:** ACCEPTED — FIXED IN PASS
- **Description:** Initial persistence spec cast error objects loosely, causing TypeScript 5.9 strict typecheck warnings.
- **Resolution:** Refactored error assertions in `database-persistence.e2e-spec.ts` to use typed error interfaces.

### PF05-REV-004: Conflation of Application Client Connections with PostgreSQL Backend Slots
- **Severity:** HIGH
- **Disposition:** ACCEPTED — FIXED IN PASS
- **Description:** Previous budget formula treated application `pg.Pool` client connections 1:1 as PostgreSQL backend slots, ignoring PgBouncer transaction-mode pooling, pool multiplicity by database/user, and withheld reserved slots.
- **Resolution:** Re-architected `packages/database/src/budget.ts` into two distinct budgets: Client Admission Budget and PostgreSQL Backend Slot Budget. Added 11 deterministic unit tests in `budget.spec.ts`.

### PF05-REV-005: Object Ownership Not Enforced During Migrations
- **Severity:** IMPORTANT
- **Disposition:** ACCEPTED — FIXED IN PASS
- **Description:** `procureflow_owner` role existed in `01-init-roles-and-db.sh`, but `migration.sql` was executed as `procureflow_migrator` without `SET ROLE procureflow_owner;`, leaving tables owned by the migrator.
- **Resolution:** Added `SET ROLE procureflow_owner;` and `RESET ROLE;` to `migration.sql`. Added integration tests in `database-persistence.e2e-spec.ts` verifying that `organizations` and `update_organizations_updated_at` are owned by `procureflow_owner`, and that `procureflow_app` is denied CREATE, ALTER, and DROP.

### PF05-REV-006: Competing `updated_at` Authority Between Prisma and PostgreSQL Trigger
- **Severity:** MEDIUM
- **Disposition:** ACCEPTED — FIXED IN PASS
- **Description:** `packages/database/prisma/schema.prisma` declared `@updatedAt` on `Organization.updatedAt` while a PostgreSQL database trigger (`set_organizations_updated_at`) simultaneously updated the timestamp, creating competing update authority.
- **Resolution:** Removed `@updatedAt` from `schema.prisma`, establishing the PostgreSQL database trigger as the sole, authoritative updater across all clients and raw queries.

### PF05-REV-007: Plaintext PgBouncer Auth File Committed in Infrastructure Directory
- **Severity:** MEDIUM
- **Disposition:** ACCEPTED — FIXED IN PASS
- **Description:** `infra/pgbouncer/userlist.txt` was tracked with synthetic plaintext credentials.
- **Resolution:** Replaced with `infra/pgbouncer/userlist.txt.template` containing non-secret placeholders (`${PROCUREFLOW_APP_PASSWORD}`, `${POSTGRES_PASSWORD}`). Added `userlist.txt` to `.gitignore`, created `scripts/database/generate-pgbouncer-auth.mjs`, and updated `scripts/repository/verify.sh`.

### PF05-REV-008: Fresh-Checkout Quick Validation Failure Due to Missing Explicit Prisma Client Generation
- **Severity:** HIGH
- **Disposition:** ACCEPTED — FIXED IN PASS
- **Description:** Hosted run 35503010825 failed during Quick validation. Because `packages/database/src/generated` is properly gitignored and clean CI environments run `pnpm install --frozen-lockfile` without automatically running `prisma generate`, subsequent `eslint .` failed with 43 errors because `client.ts` imported from unresolved `./generated/prisma/client.js`.
- **Resolution:** Updated `ci:quick` in `package.json` to explicitly invoke `pnpm run db:generate` before `lint` and `typecheck`. Added `**/src/generated/**` to `eslint.config.mjs` ignores and `.prettierignore` so generated boilerplate is not linted, while consumer files typecheck cleanly. Verified offline generation requires no database or Docker. Tested by deleting `packages/database/src/generated`, reproducing the exact 43 lint errors, and verifying clean `pnpm install --frozen-lockfile && pnpm ci:quick` pass.

### PF05-REV-009: Deep Validation Job Missing Independent Prisma Generation in Hosted Multi-Job Runner
- **Severity:** HIGH
- **Disposition:** ACCEPTED — FIXED IN PASS
- **Description:** Hosted run 35503521038 succeeded on Quick Validation, but Deep Validation failed on its fresh runner because Quick and Deep are independent GitHub Actions jobs. The Deep runner performs a fresh clone and dependency install, and `ci:deep` did not invoke `db:generate` prior to `test:coverage`, causing Jest to fail with `Could not locate module ./generated/prisma/client.js`.
- **Resolution:** Updated `ci:deep` in `package.json` to be independently self-sufficient by prefixing with `pnpm run db:generate`. Deleted `packages/database/src/generated/` and verified clean `pnpm install --frozen-lockfile && pnpm ci:deep` passed all 13 suites, 49 tests, 100% monorepo coverage, and post-build gates.
