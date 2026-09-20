# PF-06 Implementation Notes — NestJS Database Runtime and Readiness

This document details the architectural implementation, design choices, and structural mechanics of connecting the NestJS API application (`@procureflow/api`) to the PostgreSQL 18 persistence layer (`@procureflow/database`).

---

## 1. Architectural Topology

```
apps/api/src/
├── app.module.ts
├── database/
│   ├── database.config.ts        # URL parsing, validation, and redaction logic
│   ├── database.tokens.ts        # DATABASE_CONFIG dependency injection token
│   ├── database.service.ts       # Single-client lifecycle, ping, and shutdown management
│   └── database.module.ts        # Configures and exports DatabaseService & tokens
└── health/
    ├── database.health.ts        # DatabaseHealthIndicator (Terminus integration)
    ├── health.controller.ts      # GET /health/live and GET /health/ready endpoints
    └── health.module.ts          # Integrates TerminusModule with DatabaseModule
```

---

## 2. Core Invariant Implementations

### A. One Application Instance Owns One Database Client Lifecycle
- The `DatabaseClient` (encapsulating `PrismaClient` with `@prisma/adapter-pg` over `pg.Pool`) is strictly managed by `DatabaseService`.
- Neither controllers, health indicators, nor external modules directly construct Prisma.
- `DatabaseService` maintains an internal singleton reference `private client: DatabaseClient | null = null`. Calling `getClient()` lazily provisions the client on first access and reuses it on all subsequent calls.

### B. Process Liveness Independence
- `GET /health/live` remains a process-only probe returning `{ status: "ok", service: "procureflow-api" }` with HTTP 200.
- It has zero dependencies on `DatabaseService` or external infrastructure.
- Complete database unavailability, network partition, or connection pool exhaustion never causes `GET /health/live` to fail.

### C. Database-Backed Readiness
- `GET /health/ready` evaluates real database availability via `DatabaseService.ping()`, which executes a lightweight `SELECT 1` through Prisma.
- Healthy database state returns HTTP 200:
  ```json
  {
    "status": "ok",
    "info": { "database": { "status": "up" } },
    "error": {},
    "details": { "database": { "status": "up" } }
  }
  ```
- Unavailable or misconfigured database state returns HTTP 503:
  ```json
  {
    "status": "error",
    "info": {},
    "error": { "database": { "status": "down", "message": "Database ping failed" } },
    "details": { "database": { "status": "down", "message": "Database ping failed" } }
  }
  ```

### D. Zero Information Disclosure Policy
- `DatabaseHealthIndicator` catches all exceptions during `ping()` and maps them to a generic, static payload: `{ database: { status: "down", message: "Database ping failed" } }`.
- Under no circumstance are PostgreSQL driver messages (`ECONNREFUSED`, `password authentication failed`), hostnames, port numbers, usernames, passwords, or SQL queries emitted in HTTP responses or stderr logs.

### E. Graceful Teardown and Handle Management
- `DatabaseService` implements `OnApplicationShutdown` and `OnModuleDestroy`.
- On shutdown signals (`SIGTERM`, `SIGINT`) or programmatic `app.close()`, `DatabaseService.close()` executes `prisma.$disconnect()` followed by `pool.end()`.
- Verified with Jest `--detectOpenHandles --forceExit=false` to confirm zero dangling event loop handles or sockets.

---

## 3. Configuration Contract

- Configuration enters via `DATABASE_CONFIG` token.
- `resolveDatabaseConfig(process.env)` parses `DATABASE_URL`, verifying protocol (`postgresql:` or `postgres:`).
- If `DATABASE_URL` is omitted:
  - The API application still starts up successfully (preserving process liveness).
  - `GET /health/ready` immediately reports `503 Service Unavailable` with status `down`.
- If explicit strict validation is required, `readRequiredDatabaseConfig(process.env)` throws a `DatabaseConfigError` with clean, non-leaking messages.

---

## 4. Migration & Persistence Authority

- PF-06 introduces **zero schema changes** and **zero new migrations**.
- The existing PF-05 migration history (`20260919000000_init_organizations`) remains authoritative.
- Direct database execution (`prisma db push`) remains strictly prohibited across all workspaces.
