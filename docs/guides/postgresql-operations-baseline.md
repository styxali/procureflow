# PostgreSQL Operations Baseline Guide

This guide details the PostgreSQL 18 and PgBouncer operational baseline, role model, durability configuration, connection budgeting, and MVCC/autovacuum/WAL maintenance.

---

## 1. Engine & Container Baseline

- **Database Engine:** PostgreSQL 18.6
- **Container Image:** `postgres:18.6-bookworm`
- **Docker Volume Storage Rule (PostgreSQL 18):**
  - Container PGDATA: `/var/lib/postgresql/18/docker`
  - Container Volume Mount: `/var/lib/postgresql`
  - *Critical Note:* Older images mounted `/var/lib/postgresql/data`. Mounting `/var/lib/postgresql/data` under PG18 breaks persistence or results in silent volume misplacement.
- **Connection Multiplexer:** PgBouncer 1.25.2 (`pgbouncer/pgbouncer:1.25.2`)

---

## 2. Role Model & Security Boundaries

ProcureFlow enforces least-privilege role separation:

```
+---------------------------------------------------------------------------------+
|                                 Role Hierarchy                                  |
+---------------------------------------------------------------------------------+

                      +----------------------------------+
                      |         procureflow_owner        |
                      |  NOLOGIN                         |
                      |  Owns database, schemas, tables  |
                      +----------------------------------+
                                       ^
                                       | INHERIT / MEMBER
                                       |
                      +----------------------------------+
                      |       procureflow_migrator       |
                      |  LOGIN                           |
                      |  Runs migrations & admin DDL     |
                      +----------------------------------+

                      +----------------------------------+
                      |         procureflow_app          |
                      |  LOGIN                           |
                      |  DML ONLY (SELECT, INSERT,       |
                      |            UPDATE, DELETE)       |
                      |  NO SUPERUSER, NO CREATEDB,      |
                      |  NO CREATEROLE, NO DDL           |
                      +----------------------------------+
```

### Authentication Invariants
- Host authentication: `SCRAM-SHA-256` for both PostgreSQL (`pg_hba.conf`) and PgBouncer (`userlist.txt`).
- Passwords are local synthetic test values in local development; production environments must inject secure credentials via secret managers.

---

## 3. Connection Budgeting & Pooling Architecture

ProcureFlow distinguishes between two separate connection budgets:

### A. Client / PgBouncer Admission Budget
Application client connections terminate at PgBouncer. They consume client file descriptors, not PostgreSQL backend processes:

$$\text{application\_client\_connections} = \text{instances} \times \text{application\_pool\_max}$$
$$\text{application\_client\_connections} + \text{operational\_clients} + \text{headroom} \le \text{pgbouncer\_max\_client\_conn}$$

Baseline: $2 \times 10 + 10 + 10 = 40 \le 100$ (Surplus: 60 client slots).

### B. PostgreSQL Backend Slot Budget
PostgreSQL processes queries using dedicated backend threads. Backend capacity is strictly bounded:

$$\text{regular\_postgres\_slots} = \text{max\_connections} - \text{superuser\_reserved} - \text{reserved}$$
$$\sum \text{server\_pool\_max (across all database/user pools)} + \text{migrator\_direct} + \text{operational\_direct} + \text{headroom} \le \text{regular\_postgres\_slots}$$

Where $\text{server\_pool\_max} = \text{pool\_size} + \text{reserve\_pool\_size}$. Note that `min_pool_size` is an idle floor within `pool_size` and is not additive.

Baseline: $20 \text{ (server pool)} + 5 \text{ (migrator)} + 5 \text{ (operational)} + 10 \text{ (headroom)} = 40 \le 55 \text{ (regular slots)}$ (Surplus: 15 slots).

### Declared Engineering Baseline

| Parameter | Value | Location | Description |
|---|---|---|---|
| `max_connections` | 60 | PostgreSQL | Maximum concurrent backend processes |
| `superuser_reserved_connections` | 3 | PostgreSQL | Reserved for superuser emergency access |
| `reserved_connections` | 2 | PostgreSQL | Reserved for maintenance roles |
| `regular_slots` | 55 | PostgreSQL | Available ordinary backend slots (`60 - 3 - 2`) |
| `max_client_conn` | 100 | PgBouncer | Maximum frontend client connections allowed |
| `default_pool_size` | 15 | PgBouncer | Target server connections for `procureflow/procureflow_app` |
| `min_pool_size` | 2 | PgBouncer | Minimum open server connections kept warm (floor, not additive) |
| `reserve_pool_size` | 5 | PgBouncer | Burst server connections during peak load |
| `reserve_pool_timeout` | 3s | PgBouncer | Delay before activating reserve pool |
| `pool_mode` | transaction | PgBouncer | Connections released at transaction end |
| `max_prepared_statements` | 100 | PgBouncer | LRU prepared statement cache per connection |
| `Pool.max` | 10 | node-postgres | Maximum client sockets per app instance |
| `connectionTimeoutMillis` | 3000ms | node-postgres | Fail-fast timeout for client checkout |
| `idleTimeoutMillis` | 10000ms | node-postgres | Disconnect idle client sockets |
| `maxLifetimeSeconds` | 300s | node-postgres | Maximum lifespan of a client socket |

---

## 4. Durability, Checkpoints, & WAL

ProcureFlow requires full durability guarantees. Weakening durability settings for synthetic speed is strictly prohibited in authoritative configurations.

### Invariants
- `fsync = on`: Commits are written to physical persistent storage before returning.
- `full_page_writes = on`: Protects against partial-page writes during power failure.
- `synchronous_commit = on`: Transactions do not return success until WAL is flushed.
- `wal_level = replica`: Supports point-in-time recovery and replication baselines.

### Checkpoint Behavior
Checkpoints flush dirty shared buffer pages to disk and write a checkpoint record to WAL. The baseline keeps standard PostgreSQL defaults:
- `checkpoint_timeout = 5min`
- `checkpoint_completion_target = 0.9` (smooths I/O across the checkpoint window)

---

## 5. MVCC, Autovacuum, & Freeze Management

### Multi-Version Concurrency Control (MVCC)
In PostgreSQL, `UPDATE` and `DELETE` operations do not overwrite data in place; they write new tuple versions and mark older versions as dead.
- **VACUUM:** Scans pages and marks dead tuple space as reusable for subsequent inserts. It does not return disk space to the operating system unless pages at the physical end of the table become empty.
- **ANALYZE:** Updates the `pg_statistic` catalogs used by the query planner to calculate optimal join orders and scan strategies.
- **VACUUM FULL:** Requires an exclusive table lock (`ACCESS EXCLUSIVE`) and rewrites the entire table. It is NOT routine maintenance and should never be scheduled during regular operations.

### Transaction ID Wraparound & Freezing
PostgreSQL 32-bit transaction IDs wrap around after $\approx 2$ billion transactions.
- Autovacuum periodically freezes old tuple transaction IDs (`relfrozenxid`), converting them to frozen IDs that are visible to all current and future transactions.
- The `autovacuum_freeze_max_age` threshold triggers emergency anti-wraparound autovacuum if normal autovacuum fails to keep pace.

---

## 6. Operational CLI Diagnostics

ProcureFlow provides repository-owned diagnostic commands to inspect database health without leaking credentials:

### Vacuum and Dead Tuple Status
```bash
pnpm db:vacuum:status
```
Outputs live vs. dead tuple counts, last vacuum/analyze timestamps, and `age(relfrozenxid)` for wraparound monitoring.

### WAL & Durability Status
```bash
pnpm db:wal:status
```
Outputs WAL write statistics, full page image counts, WAL syncs, and durability settings from `pg_stat_wal` and `pg_settings`.

### Connection Activity
```bash
pnpm db:connections
```
Outputs active session counts grouped by state (`active`, `idle`, `idle in transaction`) from `pg_stat_activity` alongside configured limits.

### PgBouncer Pool Status
```bash
pnpm db:pool:status
```
Outputs PgBouncer pool topology, active/waiting client connections, and server connection usage.

---

## 7. Deferred Capabilities & Future Scope

The following production concerns are intentionally deferred to future slices:
- Production Azure Database for PostgreSQL provisioning.
- High Availability (HA) automatic failover and read replicas.
- Automated backup verification, Point-in-Time Recovery (PITR) drills.
- Row-Level Security (RLS) tenant isolation policies.
