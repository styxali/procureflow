# PR Description: feat(database): establish PostgreSQL 18 foundation

## Summary
Establishes the authoritative PostgreSQL 18 database foundation, PgBouncer 1.25.2 transaction pooling, Prisma 7 with `@prisma/adapter-pg`, reviewed forward migrations, least-privilege database roles, dual connection budget verification, and hermetic disposable Testcontainers integration testing.

Refs #13

---

## Authority & Architecture Invariants

- **PostgreSQL 18 Authority:** PostgreSQL 18 owns durable state, native UUIDv7 primary keys (`DEFAULT uuidv7()`), uniqueness constraints, and the single database-level authority for `updated_at` via `BEFORE UPDATE` trigger. Competing `@updatedAt` directives in Prisma schema are omitted.
- **Role Model & Object Ownership:**
  - `procureflow_owner` (NOLOGIN): Authoritative owner of database, schema, tables, and trigger functions (proven via `pg_tables.tableowner` and `pg_proc.proowner`).
  - `procureflow_migrator` (LOGIN): Member of owner role; runs migrations and administrative DDL via `DIRECT_DATABASE_URL` directly against PostgreSQL port 54320 under `SET ROLE procureflow_owner;` and `RESET ROLE;`.
  - `procureflow_app` (LOGIN): DML only (`SELECT`, `INSERT`, `UPDATE`, `DELETE`). Zero table ownership, denied DDL (`CREATE`, `ALTER`, `DROP` rejected with SQLSTATE `42501`), no superuser, no `CREATEDB`, no `CREATEROLE`, no `BYPASSRLS`.
- **PgBouncer Multiplexing & Auth Security:** Configured with `pool_mode = transaction` and `max_prepared_statements = 100` on port 64320. Auth file uses gitignored runtime generation from non-secret `userlist.txt.template`.
- **Dual Connection Budget Model:**
  - **Client Admission Budget:**
    $$\text{app\_instances (2)} \times \text{app\_pool (10)} + \text{operational (10)} + \text{headroom (10)} = 40 \le \text{pgbouncer\_max\_client\_conn (100)}$$
  - **PostgreSQL Backend Slot Budget:**
    $$\text{PgBouncer server pool max (20)} + \text{migrator direct (5)} + \text{operational direct (5)} + \text{headroom (10)} = 40 \le \text{regular\_postgres\_slots (55)}$$
    $$\text{regular\_postgres\_slots} = \text{max\_connections (60)} - \text{superuser\_reserved (3)} - \text{reserved (2)}$$
  Enforced via `pnpm db:budget:check` and integrated into `ci:deep`.
- **Version-Pinned Images & Provenance:**
  - `postgres:18.6-bookworm`: Version-pinned Docker Official Library image (`docker.io/library/postgres`), resolved manifest digest `sha256:3725f4e2499eef5134592b3b4ab79a543ed7f8e533b05b5b637af926630f6650`.
  - `pgbouncer/pgbouncer:1.25.2`: Version-pinned community Docker Hub image (`docker.io/pgbouncer/pgbouncer`), resolved manifest digest `sha256:c0c55b277858ca308eb5df7baf8b83fbaea60b2c666604f29d8fe25e9decac68`.
- **Durability Invariants:** `fsync = on`, `full_page_writes = on`, `synchronous_commit = on`, `wal_level = replica`. Autovacuum active globally.
- **Reviewed Forward-Only Migrations:** Prohibits `prisma db push` across all repository and package scripts. First reviewed migration `20260919000000_init_organizations/migration.sql` creates the `organizations` table.
- **Hermetic Integration Tests:** 100% real-PostgreSQL proof via `@testcontainers/postgresql` (disposable PostgreSQL 18.6 containers). Zero mocks, zero SQLite/in-memory shortcuts, zero reliance on developer-local Compose state.

---

## Engineering Review and Verification Record

- **Maintainer Authority:** Ali (@styxali) retains sole authority over Git/GitHub (`git`, `gh`, branch management, settings, PR review, merge).
- **Verification Discipline:** Full suite of unit tests, Testcontainers integration tests, negative probes, and evidence documentation executed locally without executing unauthorized Git commands.
- **Key Review Findings & Resolutions:**
  - `PF05-REV-001`: PostgreSQL 18 `pg_stat_wal` column migration to `pg_stat_io` resolved.
  - `PF05-REV-002`: Sequential container execution with `--runInBand` and forced stats flush resolved.
  - `PF05-REV-003`: Typed error assertions in tests resolved.
  - `PF05-REV-004`: Re-architected dual connection budget model (Client Admission vs Backend Slots).
  - `PF05-REV-005`: Enforced `procureflow_owner` object ownership via migration `SET ROLE` and verified via tests.
  - `PF05-REV-006`: Removed competing `@updatedAt` from Prisma schema; established database trigger as sole authority.
  - `PF05-REV-007`: Replaced committed plaintext auth file with template and gitignored runtime generator.
- **Negative Proofs:**
  - Proved native SQLSTATE `42P01` before migration deployment (RED test).
  - Proved duplicate slug rejection via Prisma `P2002` and native SQLSTATE `23505`.
  - Proved runtime role DDL denial (CREATE, ALTER, DROP) via SQLSTATE `42501`.
  - Proved bounded connection pool acquisition timeout and recovery under saturation.
  - Proved negative migration history probe fails repository verifier if checksum or `uuidv7()` is altered.
  - Proved zero open handles with Jest `--detectOpenHandles --forceExit=false`.

---

## Verification Results

- `pnpm repo:check`: PASS (All repository governance and database invariant checks)
- `pnpm format:check`: PASS (All files adhere to Prettier)
- `pnpm lint`: PASS (0 errors, 0 warnings)
- `pnpm typecheck`: PASS (TypeScript 5.9 strict composite builds clean)
- `pnpm test:coverage`: PASS (13 test suites, 49 tests, 100% monorepo line/branch/stmt/func coverage)
- `pnpm ci:quick`: PASS
- `pnpm ci:deep`: PASS
- `pnpm ci:full`: PASS
- `pnpm act:pr`: PASS
- `pnpm act:full`: PASS

---

## Non-Goals & Scope Boundaries

- **No API Database Wiring:** `@procureflow/database` is not imported by `@procureflow/api` in this milestone.
- **No Readiness Endpoint:** `GET /health/ready` remains unimplemented (returns HTTP 404).
- **No Tenancy / RLS:** Multi-tenant request context and Row-Level Security policies are deferred.
- **No Messaging / Cache:** RabbitMQ and Redis remain absent.
- **No Cloud Deployment:** Azure PostgreSQL cloud provisioning, HA failover, and backup drills are deferred.
