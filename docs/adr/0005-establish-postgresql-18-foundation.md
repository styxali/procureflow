# ADR-0005: Establish PostgreSQL 18 Database Foundation, PgBouncer, and Reviewed Migrations

* **Status:** Accepted
* **Date:** 2026-09-19
* **Decision owner:** Ali (@styxali)

---

## 1. Context and Problem Statement

ProcureFlow previously established repository governance (PF-01), a strict TypeScript/Jest baseline (PF-02), an initial NestJS Express API (PF-03), and staged CI (PF-04). However, the platform possessed zero durable state.

When introducing persistent data storage to an enterprise procurement system, databases are often treated as passive storage layers where ORMs generate schemas dynamically, applications run as superuser or table owners, connection pools are unmanaged, and migrations are applied without deterministic review. This leads to connection exhaustion, race conditions, accidental schema mutations at runtime, schema drift across environments, and unprincipled concurrency failures.

We require an authoritative database architecture that establishes PostgreSQL as the true authority for state, constraints, and identity, while providing safe transaction pooling via PgBouncer, type-safe query generation via Prisma, strictly separated migration and runtime roles, explicit connection budgets, and automated verification using disposable PostgreSQL containers.

---

## 2. Decision Drivers

1. **Database Authority:** PostgreSQL owns durable state, UUIDv7 generation, uniqueness, check constraints, foreign keys, timestamps, and migration state. ORM validation supplements but never replaces database-level enforcement.
2. **PostgreSQL 18 Features & Storage Semantics:** Leverage PostgreSQL 18.6 for native UUIDv7 primary keys (`DEFAULT uuidv7()`), modernized connection reservation primitives (`reserved_connections`), and conform strictly to the PG18 Docker volume layout (`/var/lib/postgresql`).
3. **Privilege Separation & Least Privilege:** The application runtime identity (`procureflow_app`) must possess only Data Manipulation Language (DML) privileges on application tables. It must have zero DDL privileges, cannot own tables, cannot create databases or roles, and cannot bypass security policies. Migrations must execute under a dedicated privileged role (`procureflow_migrator`).
4. **Connection Route Separation:** Split database connectivity into two explicit paths:
   - Direct connection (`DIRECT_DATABASE_URL`) directly to PostgreSQL for migration and administrative tooling.
   - Pooled connection (`DATABASE_URL`) through PgBouncer for application query execution.
5. **Connection Budget Coherence:** Formulate and enforce strict mathematical inequalities across PostgreSQL connection limits, PgBouncer pool sizing, and application `node-postgres` pool capacity to prevent connection exhaustion.
6. **Transaction Pooling Mode:** Configure PgBouncer in `pool_mode = transaction` with prepared statement caching (`max_prepared_statements > 0`) to maximize connection reuse across stateless application processes.
7. **Reviewed Forward-Only Migrations:** Prohibit dynamic schema pushing (`prisma db push`) in shared and persistent environments. All schema transitions must be reviewed SQL migrations committed to version control and applied sequentially.
8. **Disposable Real-PostgreSQL Verification:** Verify persistence, constraints, and migration behavior against disposable, real PostgreSQL 18 containers via Testcontainers rather than in-memory or mock databases.
9. **Operational Durability & Diagnostics:** Enforce WAL durability (`fsync = on`, `full_page_writes = on`) and active autovacuum. Provide operational CLI tooling to observe vacuum, freeze age, WAL, and connection health without credential exposure.

---

## 3. Decision

We establish `@procureflow/database` as the workspace package owning the database foundation, PostgreSQL 18.6 as the durable state authority, PgBouncer 1.25.2 as the connection multiplexer, and Prisma 7.10.0 with `@prisma/adapter-pg` as the type-safe client layer.

### A. Authority and Role Architecture

1. **Role Separation:**
   - `procureflow_owner` (`NOLOGIN`): Owns the database, schemas, tables, functions, and triggers.
   - `procureflow_migrator` (`LOGIN`): Member of `procureflow_owner`. Used exclusively by migration tooling (`prisma migrate deploy`, `prisma migrate status`) via `DIRECT_DATABASE_URL` directly against PostgreSQL on port 54320.
   - `procureflow_app` (`LOGIN`): Used by application runtime services via `DATABASE_URL` through PgBouncer on port 64320. Possesses only `SELECT`, `INSERT`, `UPDATE`, `DELETE` grants. Table ownership, `CREATE`, `DROP`, `ALTER`, `SUPERUSER`, `CREATEDB`, `CREATEROLE`, and `BYPASSRLS` are explicitly denied.
2. **Authentication:** All database roles authenticate using `SCRAM-SHA-256` password encryption for both PostgreSQL and PgBouncer.

### B. Connection Routing and Pooling Architecture

1. **Direct Path (`DIRECT_DATABASE_URL`):**
   - Direct path to PostgreSQL (host port 54320, container port 5432).
   - Used by Prisma CLI and administrative scripts.
   - Bypasses PgBouncer because transactional pooling prohibits session-level DDL locks and schema inspection operations.
2. **Pooled Path (`DATABASE_URL`):**
   - Routed through PgBouncer (host port 64320, container port 6432).
   - `pool_mode = transaction`: Connections are returned to the pool immediately upon transaction completion, multiplexing many client connections across a small server pool.
   - `max_prepared_statements = 100`: Preserves Prisma prepared statement compatibility over transaction pooling.
3. **Application Pool Management:**
   - Prisma Client delegates connection pooling to `@prisma/adapter-pg` backed by a bounded `pg.Pool`.
   - `Pool.max`, `connectionTimeoutMillis`, `idleTimeoutMillis`, and `maxLifetimeSeconds` are explicitly bounded to prevent unbounded client queueing or connection leaks.

### C. Dual Connection Budget Model

To prevent connection saturation and deadlock, the architecture enforces two distinct budgets:

1. **Client / PgBouncer Admission Budget:**
   $$\text{application\_client\_connections} = \text{instances} \times \text{application\_pool\_max}$$
   $$\text{application\_client\_connections} + \text{operational\_clients} + \text{headroom} \le \text{pgbouncer\_max\_client\_conn}$$

2. **PostgreSQL Backend Slot Budget:**
   $$\text{regular\_postgres\_slots} = \text{max\_connections} - \text{superuser\_reserved} - \text{reserved}$$
   $$\sum \text{server\_pool\_max (across all database/user pools)} + \text{migrator\_direct} + \text{operational\_direct} + \text{headroom} \le \text{regular\_postgres\_slots}$$

   Where $\text{server\_pool\_max} = \text{pool\_size} + \text{reserve\_pool\_size}$. `min_pool_size` is an idle floor within `pool_size` and is not additive.

**Local Engineering Baseline:**
- PostgreSQL `max_connections`: 60
- `superuser_reserved_connections`: 3
- `reserved_connections`: 2
- Available `regular_postgres_slots`: 55
- PgBouncer server pool (`procureflow/procureflow_app`): 15 pool + 5 reserve = 20 server slots
- Direct migrator connections: 5
- Direct operational connections: 5
- Backend safety headroom: 10
- Total backend demanded: $20 + 5 + 5 + 10 = 40 \le 55$ regular slots (Surplus: 15 slots)
- PgBouncer `max_client_conn`: 100
- Application process `pg.Pool.max`: 10 (2 instances * 10 pool + 10 operational + 10 headroom = $40 \le 100$, Surplus: 60 client slots)

### D. Schema and First Durable Object (`Organization`)

1. **Native UUIDv7:** Primary key defaults use PostgreSQL 18's native `DEFAULT uuidv7()` function:
   ```sql
   CREATE TABLE organizations (
       id UUID PRIMARY KEY DEFAULT uuidv7(),
       slug VARCHAR(63) NOT NULL,
       name VARCHAR(200) NOT NULL,
       created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
       updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
   );
   CREATE UNIQUE INDEX organizations_slug_key ON organizations(slug);
   ```
2. **Database-Owned Updated-At Authority:** An explicit database trigger function (`update_organizations_updated_at`) ensures `updated_at` timestamps are updated on every `UPDATE` regardless of whether the write originates from Prisma Client or raw SQL. Competing `@updatedAt` directives in Prisma schema are omitted to establish a single, unambiguous database authority.
3. **Constraint Authority:** Uniqueness (`organizations_slug_key`) is enforced by PostgreSQL index constraints. Prisma maps violations to `PrismaClientKnownRequestError` (code `P2002`), while native queries receive SQLSTATE `23505`. Both behaviors are explicitly verified.

### E. Operational Diagnostics & Durability

1. **Durability Settings:** `fsync = on`, `full_page_writes = on`, `synchronous_commit = on`, and `wal_level = replica` remain strictly enabled in all authoritative configurations. Weakening durability for synthetic benchmark speed is prohibited.
2. **Autovacuum Baseline:** Autovacuum is kept enabled globally. CLI diagnostics (`pnpm db:vacuum:status`) expose dead tuples, vacuum/analyze counts, and freeze age (`age(relfrozenxid)`) to track transaction ID wraparound risk.
3. **WAL Diagnostics:** CLI diagnostics (`pnpm db:wal:status`) expose WAL records, full page images, WAL write/sync volume, and checkpoint settings from `pg_stat_wal` and `pg_settings`.

---

## 4. Alternatives Considered

1. **Application-Generated UUIDs (v4 / client-side v7):**
   - *Rejected:* Bypasses database authority. If data is inserted via batch scripts, migrations, or administrative SQL, client-generated IDs cannot guarantee adherence to the platform's time-ordered identifier standard.
2. **Single Database Superuser Identity for Runtime:**
   - *Rejected:* Critical security vulnerability. If SQL injection or ORM escape occurs, a superuser or table-owning identity can execute DDL (`DROP TABLE`, `ALTER TABLE`) or exfiltrate all tenant schemas.
3. **Running Migrations Through PgBouncer:**
   - *Rejected:* PgBouncer transaction pooling does not support session-level transactional advisory locks or multi-statement DDL migration sequences safely.
4. **Session-Level Pooling (`pool_mode = session`):**
   - *Rejected:* Defeats the primary purpose of connection multiplexing; each client connection ties up a dedicated server connection for its entire lifetime.
5. **Using `prisma db push` in CI and Local Development:**
   - *Rejected:* Skips reviewed migration SQL files, obscures destructive schema transitions, and prevents reproducible schema migration verification in production-like environments.

---

## 5. Consequences

### Positive
- Authoritative, tamper-resistant schema enforcement backed by PostgreSQL native constraints.
- Elimination of connection saturation via PgBouncer transaction multiplexing and verified budget inequalities.
- Strict least-privilege security: runtime service compromises cannot alter table definitions or schema objects.
- High-performance, sequential UUIDv7 primary keys generated natively without third-party extensions.
- Zero reliance on mock databases; all integration tests execute against real PostgreSQL 18 containers via Testcontainers.
- Comprehensive operational observability into vacuum, WAL, and connection pools.

### Negative / Trade-offs
- Developers must maintain two database connection strings (`DIRECT_DATABASE_URL` and `DATABASE_URL`).
- PgBouncer transaction pooling requires awareness that session-level PostgreSQL features (`LISTEN/NOTIFY`, temporary tables, `SET SESSION`) are unavailable in application runtime queries.
- Running Testcontainers integration tests requires a functioning Docker daemon and takes longer than running against in-memory mocks.

---

## 6. Scope Boundaries & Deferred Capabilities

The following capabilities are explicitly deferred to subsequent slices and are not implemented in PF-05:
- NestJS API integration and `/health/ready` database checks (deferred to API integration slice).
- Tenant request context, Row-Level Security (RLS), and multi-tenancy policies (deferred to tenant isolation slice).
- High Availability (HA), streaming replication, and read replicas.
- Backup, restore, and Point-in-Time Recovery (PITR) drills.
- Azure Database for PostgreSQL cloud provisioning.
