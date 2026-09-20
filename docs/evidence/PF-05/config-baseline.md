# PF-05 Database Configuration Baseline & Rationale

## 1. Architectural Layers & Settings

```
Layer 1: PostgreSQL 18.6 (infra/postgres/postgresql.conf)
Layer 2: Host Authentication (infra/postgres/pg_hba.conf)
Layer 3: PgBouncer 1.25.2 (infra/pgbouncer/pgbouncer.ini)
Layer 4: Application Client Pool (node-postgres / @procureflow/database)
```

---

## 2. Setting Reference & Rationale

### A. Connectivity & Pooling
| Setting | Layer | Value | Purpose / Invariant |
|---|---|---|---|
| `max_connections` | PostgreSQL | `60` | Bounded server connection ceiling |
| `superuser_reserved_connections` | PostgreSQL | `3` | DBA headroom during full load |
| `reserved_connections` | PostgreSQL | `2` | Reserved for diagnostic scripts |
| `pool_mode` | PgBouncer | `transaction` | Multiplexes clients; returns connection after commit |
| `max_prepared_statements` | PgBouncer | `100` | Caches prepared statements for Prisma Client queries |
| `max_client_conn` | PgBouncer | `100` | Total admitted client connections |
| `default_pool_size` | PgBouncer | `15` | Default server connections per database/user |
| `reserve_pool_size` | PgBouncer | `5` | Headroom when pool is saturated |
| `reserve_pool_timeout` | PgBouncer | `3s` | Time before activating reserve connections |
| `Pool.max` | node-postgres | `10` | Bounded per-process connection pool |
| `Pool.min` | node-postgres | `0` | Scale down to 0 on idle |

### B. Timeouts & Bounded Operations
| Setting | Layer | Value | Failure Protected Against |
|---|---|---|---|
| `statement_timeout` | PostgreSQL | `30s` | Runaway / pathological queries |
| `lock_timeout` | PostgreSQL | `5s` | Excessive lock contention / deadlocks |
| `idle_in_transaction_session_timeout` | PostgreSQL | `60s` | Uncommitted orphaned transactions holding locks |
| `connectionTimeoutMillis` | node-postgres | `3000ms` | Hangs when PgBouncer / server pool is exhausted |
| `query_wait_timeout` | PgBouncer | `15s` | Infinite queueing when all server connections are busy |
| `idleTimeoutMillis` | node-postgres | `10000ms` | Stale connection retention in process pool |
| `maxLifetimeSeconds` | node-postgres | `300s` | Stale connection recycling |

### C. Durability & Recovery
| Setting | Layer | Value | Architectural Guarantee |
|---|---|---|---|
| `fsync` | PostgreSQL | `on` | Flushes dirty pages to durable physical storage |
| `full_page_writes` | PostgreSQL | `on` | Protects against torn pages after unexpected crash |
| `synchronous_commit` | PostgreSQL | `on` | Transaction commits guarantee WAL is flushed |
| `wal_level` | PostgreSQL | `replica` | Write-ahead logging for crash recovery and replication |
| `checkpoint_timeout` | PostgreSQL | `5min` | Bounds crash recovery replay time |
| `checkpoint_completion_target` | PostgreSQL | `0.9` | Smooths I/O across checkpoint intervals |

### D. MVCC & Autovacuum
| Setting | Layer | Value | Architectural Guarantee |
|---|---|---|---|
| `autovacuum` | PostgreSQL | `on` | Automated space reclamation & planner stats refresh |
| `autovacuum_max_workers` | PostgreSQL | `3` | Background worker limit |
| `autovacuum_naptime` | PostgreSQL | `1min` | Wakeup frequency |
| `autovacuum_vacuum_threshold` | PostgreSQL | `50` | Row change threshold before vacuuming |
| `autovacuum_analyze_threshold` | PostgreSQL | `50` | Row change threshold before analyzing |
| `autovacuum_freeze_max_age` | PostgreSQL | `200000000` | Prevents 32-bit transaction ID wraparound |
