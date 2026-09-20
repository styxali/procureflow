# Connection Budget Contract & Mathematical Model

ProcureFlow enforces two distinct connection budgets representing different boundaries in the connection topology:

```text
Application pg.Pool (Client instances)
    ──► PgBouncer Client Admission Budget (Front-Door Admission)
            ──► PgBouncer Server Pool (per database/user)
                    ──► PostgreSQL Backend Slots Budget (Server-Side Capacity)
```

---

## 1. Client / PgBouncer Admission Budget

Application client connections terminate at PgBouncer. They consume PgBouncer client file descriptors, not PostgreSQL backend process slots.

```text
application_client_connections = application_instances * application_pool_max

Constraint:
application_client_connections
  + operational_pgbouncer_clients
  + client_safety_headroom
  <= pgbouncer_max_client_conn
```

### Baseline Parameters:
- `application_instances`: 2
- `application_pool_max`: 10 (each application instance node-postgres pool `max`)
- `application_client_connections`: `2 * 10 = 20`
- `operational_pgbouncer_clients`: 10 (diagnostic CLI tools, pool inspection, monitoring)
- `client_safety_headroom`: 10 (safety margin before admission rejection)
- `pgbouncer_max_client_conn`: 100 (matches `infra/pgbouncer/pgbouncer.ini`)

### Verification:
```text
20 (app) + 10 (operational) + 10 (headroom) = 40 <= 100 max_client_conn
Client Capacity Surplus: 60 connections (supports scaling to 8 app instances)
```

---

## 2. PostgreSQL Backend Slot Budget

PostgreSQL processes each query via dedicated backend processes. Backend capacity is strictly bounded.

```text
regular_postgres_slots =
    max_connections
    - superuser_reserved_connections
    - reserved_connections

For each PgBouncer database/user server pool:
server_pool_max = pool_size + reserve_pool_size
(Note: min_pool_size is an idle floor within pool_size; it is NOT additional capacity)

Constraint:
sum(server_pool_max across all pools)
  + migrator_direct_connections
  + operational_direct_connections
  + backend_safety_headroom
  <= regular_postgres_slots
```

### PgBouncer Pool Multiplicity:
In ProcureFlow local/dev architecture, PgBouncer maintains exactly **one** database/user server pool:
- Target database: `procureflow`
- Target user: `procureflow_app`
- `pool_size`: 15
- `reserve_pool_size`: 5
- `min_pool_size`: 2 (floor inside 15, not added)
- `server_pool_max`: `15 + 5 = 20`

### Direct (Non-PgBouncer) Connections:
- `migrator_direct_connections`: 5 (Prisma migration CLI / administrative schema deploy)
- `operational_direct_connections`: 5 (direct operational/psql connections)
- `backend_safety_headroom`: 10

### Verification:
```text
regular_postgres_slots = 60 (max) - 3 (superuser) - 2 (reserved) = 55 slots

total_backend_demanded =
    20 (PgBouncer server max)
    + 5 (migrator direct)
    + 5 (operational direct)
    + 10 (backend headroom)
    = 40 slots

40 <= 55 regular slots
Backend Slots Surplus: 15 unallocated slots
```

---

## 3. Multiplexing Invariant

PgBouncer provides genuine connection multiplexing:

```text
sum(server_pool_max) [20] << pgbouncer_max_client_conn [100]
```

Multiplying application instances (e.g., from 2 to 6) consumes client admission capacity (20 -> 60) without expanding PostgreSQL backend slot demand (remains 20).

---

## 4. Local Development Baseline Settings Table

| Layer | Parameter | Value | Rationale |
|---|---|---|---|
| **PostgreSQL** | `max_connections` | `60` | Bounded connection ceiling for local container |
| **PostgreSQL** | `superuser_reserved_connections` | `3` | Guarantees DBA recovery access during full load |
| **PostgreSQL** | `reserved_connections` | `2` | Guarantees non-superuser operational diagnostics |
| **PostgreSQL** | `regular_slots` | `55` | Available regular backend capacity (`60 - 3 - 2`) |
| **PgBouncer** | `max_client_conn` | `100` | Front-door admission capacity |
| **PgBouncer** | `default_pool_size` | `15` | Steady-state server pool size for `procureflow/procureflow_app` |
| **PgBouncer** | `min_pool_size` | `2` | Pre-warmed idle connection floor (not additive) |
| **PgBouncer** | `reserve_pool_size` | `5` | Burst headroom when default pool is saturated |
| **PgBouncer** | `reserve_pool_timeout` | `3s` | Timeout before activating reserve pool |
| **node-postgres** | `max` | `10` | Per-process client pool limit |
| **node-postgres** | `min` | `0` | Scale down to 0 on idle |
| **node-postgres** | `connectionTimeoutMillis` | `3000ms` | Fails fast if pool or PgBouncer cannot supply a client |
| **node-postgres** | `idleTimeoutMillis` | `10000ms` | Closes idle connections after 10 seconds |
| **node-postgres** | `maxLifetimeSeconds` | `300s` | Rotates connections every 5 minutes |
