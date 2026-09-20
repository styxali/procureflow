# ADR-0006: Integrate PostgreSQL into NestJS API Runtime and Expose Database-Backed Readiness

* **Status:** Accepted
* **Date:** 2026-09-20
* **Decision owner:** Ali (@styxali)

---

## 1. Context and Problem Statement

ProcureFlow previously implemented the baseline NestJS Express API (PF-03) with a static liveness endpoint (`GET /health/live`) and established an authoritative PostgreSQL 18 and PgBouncer persistence package (`@procureflow/database`, PF-05). However, these two subsystems existed as disconnected foundations:

1. The API application had no runtime dependency on `@procureflow/database`.
2. Traffic-routing layers (e.g., ingress controllers, load balancers, container orchestrators) could not query whether the application was actually capable of fulfilling database-backed requests.
3. If health checks conflate liveness with dependency availability, a transient database blip or failover causes orchestrators to terminate and restart healthy application pods in an unrecoverable restart loop.
4. If health check endpoints expose unredacted error details (connection strings, hostnames, ports, credentials, or SQL text), infrastructure failures become critical security disclosure vectors.

We require an explicit NestJS runtime boundary that connects the API application to the `@procureflow/database` client while strictly decoupling process liveness from database readiness.

---

## 2. Decision Drivers

1. **Decoupled Liveness vs. Readiness:**
   - `GET /health/live` must reflect only whether the Node.js process and HTTP event loop are functioning. Database failure must never cause liveness to fail.
   - `GET /health/ready` must reflect whether the application can successfully query PostgreSQL. PostgreSQL outage or misconfiguration must yield HTTP 503 so upstream load balancers stop sending traffic to the node without triggering restart loops.
2. **Single Controlled Client Lifecycle:**
   - One NestJS application instance must own exactly one database client (`PrismaClient` + `pg.Pool`).
   - Controllers and health indicators must never instantiate Prisma or connect directly to PostgreSQL.
3. **Lazy Connection Initialization:**
   - Database connection pools must initialize lazily upon first query or ping. Unavailability of PostgreSQL at process boot time must not abort application startup, preserving container observability and liveness routing.
4. **Strict Error Sanitization:**
   - Health check failure responses must return standardized status payloads. They must never disclose database URLs, usernames, passwords, hostnames, port numbers, SQL queries, stack traces, or raw driver error strings.
5. **Graceful Teardown:**
   - On application shutdown (`SIGTERM`, `app.close()`), the application must flush pending operations and close Prisma and connection pool sockets cleanly, preventing dangling handles and connection leaks.
6. **Zero Schema Modification:**
   - PF-06 establishes only the application-to-database runtime bridge; it makes zero changes to database migrations, schemas, or data models.

---

## 3. Decision

We integrate `@procureflow/database` into `@procureflow/api` through dedicated `DatabaseModule` and `HealthModule` layers using `@nestjs/terminus` (v11.1.1 pinned) for standardized readiness monitoring.

### A. Architecture and Component Boundary

```
AppModule
  ├── DatabaseModule (exports DatabaseService, DATABASE_CONFIG)
  │     ├── DATABASE_CONFIG (symbol token, resolves validated ApiDatabaseConfig)
  │     └── DatabaseService (encapsulates DatabaseClient, ping, graceful close)
  └── HealthModule (TerminusModule, DatabaseModule)
        ├── HealthController
        │     ├── GET /health/live  --> static process health
        │     └── GET /health/ready --> delegates to HealthCheckService
        └── DatabaseHealthIndicator (extends HealthIndicator, invokes DatabaseService.ping())
```

1. **DatabaseModule & DatabaseService:**
   - `DatabaseService` implements `OnApplicationShutdown` and `OnModuleDestroy`.
   - `DatabaseService` holds a single `DatabaseClient` reference, created lazily via `createDatabaseClient` from `@procureflow/database`.
   - Exposes `async ping(): Promise<void>` which executes `SELECT 1` via Prisma.
   - Exposes `async close(): Promise<void>` which cleanly disconnects Prisma and ends the `pg.Pool`.
2. **DatabaseHealthIndicator:**
   - Inherits from `@nestjs/terminus` `HealthIndicator`.
   - Calls `databaseService.ping()`. On success, returns `{ database: { status: 'up' } }`.
   - On exception, catches all errors and throws `HealthCheckError` containing `{ database: { status: 'down', message: 'Database ping failed' } }`. No driver error or sensitive data is included in the exception payload.
3. **HealthController:**
   - `GET /health/live`: Returns `{ status: 'ok', service: 'procureflow-api' }` with HTTP 200 without checking external dependencies.
   - `GET /health/ready`: Annotated with `@HealthCheck()`, executing `healthCheckService.check([ () => this.databaseHealthIndicator.isHealthy('database') ])`. Returns HTTP 200 when PostgreSQL is up, HTTP 503 when down.

### B. Configuration Contract

- `DATABASE_URL` enters through `resolveDatabaseConfig(process.env)` or `readRequiredDatabaseConfig(process.env)`.
- Validates protocol (`postgresql:` or `postgres:`).
- When `DATABASE_URL` is omitted, `DatabaseService` handles missing configuration safely by failing readiness checks (HTTP 503) without crashing the process or preventing liveness checks from passing.

---

## 4. Consequences

### Positive
- Ingress routers and orchestrators can accurately route traffic only to ready pods using `GET /health/ready`.
- Process liveness remains robust against transient database outages, preventing cascade restart storms.
- Connection leaks are prevented through explicit lifecycle hooks (`OnApplicationShutdown`).
- Health endpoints are safe against information disclosure vulnerabilities.
- Verified with 100% test coverage across unit tests, real PostgreSQL 18 Testcontainers integration tests, and compiled process smoke execution.

### Negative / Trade-offs
- Adds `@nestjs/terminus` (11.1.1) to `apps/api` dependencies.
- Readiness checks execute a lightweight query (`SELECT 1`), consuming minor connection pool capacity during periodic health polling (mitigated by bounded pool defaults and high health check intervals).
