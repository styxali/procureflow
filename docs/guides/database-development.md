# Database Development Guide

This guide establishes the workflow, architecture, and operational practices for managing schema definitions, migrations, and database access within the `@procureflow/database` package.

---

## 1. Architectural Boundary & Responsibilities

The `@procureflow/database` workspace package owns:
- Prisma schema definition (`prisma/schema.prisma`)
- Prisma configuration (`prisma.config.ts`)
- SQL migration history (`prisma/migrations/`)
- Type-safe generated client (`src/generated/prisma`)
- Runtime client and connection pool factory (`src/client.ts`)
- Direct connection utilities for testing and diagnostics (`src/direct.ts`)
- Connection budget validation (`src/budget.ts`)
- Automated integration tests and operational drills (`test/`)

Applications and services within ProcureFlow import database capabilities exclusively from `@procureflow/database`. Direct dependency on `@prisma/client`, `prisma`, or raw `pg` in consuming applications without this boundary is prohibited.

---

## 2. Dual Connection Architecture

ProcureFlow enforces a strict separation between migration/administrative traffic and application runtime traffic via two distinct connection strings:

```
+-------------------------------------------------------------------------------+
|                             ProcureFlow Application                           |
+-------------------------------------------------------------------------------+
         |                                                  |
         | DIRECT_DATABASE_URL                              | DATABASE_URL
         | (procureflow_migrator)                           | (procureflow_app)
         v                                                  v
+-----------------------+                         +-------------------+
|  Prisma CLI / Admin   |                         |   pg.Pool Bounded |
+-----------------------+                         +-------------------+
         |                                                  |
         | Direct                                           | Pooled
         |                                                  v
         |                                        +-------------------+
         |                                        |  PgBouncer:64320  |
         |                                        | (transaction mode)|
         |                                        +-------------------+
         |                                                  |
         +--------------------+-----------------------------+
                              |
                              v
                    +--------------------+
                    |  PostgreSQL:54320  |
                    | (PostgreSQL 18.6)  |
                    +--------------------+
```

### A. Direct Path (`DIRECT_DATABASE_URL`)
- **Port:** `54320` (container internal `5432`)
- **Role:** `procureflow_migrator`
- **Purpose:** Used exclusively by Prisma CLI (`prisma migrate dev`, `prisma migrate deploy`, `prisma migrate status`) and administrative maintenance scripts.
- **Why Direct:** Migration operations require session-level DDL locks, advisory locking mechanisms, and catalog inspection that cannot operate safely over transactional connection poolers.

### B. Runtime Pooled Path (`DATABASE_URL`)
- **Port:** `64320` (PgBouncer container internal `6432`)
- **Role:** `procureflow_app`
- **Purpose:** Used by application runtime processes via the `@procureflow/database` client factory.
- **Why Pooled:** Multiplexes short-lived transactions from multiple application instances across a small, bounded set of backend server connections, preventing PostgreSQL process bloat and memory exhaustion.

---

## 3. Migration Workflow

All schema alterations must be committed as reviewed SQL migrations. Dynamic schema pushing is prohibited in shared and persistent environments.

### Rule: Prohibited Commands
```bash
# NEVER RUN IN PERSISTENT OR REPOSITORY ENVIRONMENTS:
prisma db push
```
`prisma db push` bypasses version-controlled migration files, risks unreviewed destructive data loss, and leaves no audit trail.

### Step 1: Modifying Schema
Edit `packages/database/prisma/schema.prisma` to declare the desired state.

### Step 2: Creating a Migration (Local Development)
With the local Docker Compose environment running (`pnpm db:up`):
```bash
pnpm db:migrate:dev -- --name <descriptive_name>
```
Prisma generates a new directory in `packages/database/prisma/migrations/<timestamp>_<name>/migration.sql`.

### Step 3: Mandatory Migration Review
Before committing, inspect the generated `migration.sql` file and verify:
1. **Identifiers:** Ensure primary keys use database-owned defaults (e.g., `DEFAULT uuidv7()`).
2. **Nullability & Constraints:** Verify `NOT NULL` constraints and explicit `UNIQUE` indexes.
3. **Triggers:** If database-owned timestamp triggers are required (e.g., `updated_at`), add the trigger definition directly to the `migration.sql`.
4. **Grants:** Verify that runtime roles receive appropriate DML privileges and no unintended DDL privileges.

### Step 4: Applying Migrations
In CI, test environments, and deployment pipelines:
```bash
pnpm db:migrate:deploy
```
Check application status:
```bash
pnpm db:migrate:status
```

---

## 4. Connection Budget Rules

Connection allocations must satisfy the connection budget inequality:

$$\text{PostgreSQL max\_connections} > \text{superuser\_reserved} + \text{reserved} + \text{migrator direct} + \text{PgBouncer server pool} + \text{safety margin}$$

$$\sum \text{pg.Pool.max (app processes)} \le \text{PgBouncer max\_client\_conn}$$

Verify budget coherence locally:
```bash
pnpm db:budget:check
```

---

## 5. Integration Testing with Testcontainers

Integration tests in `@procureflow/database` do NOT connect to the developer's local Docker Compose database. Instead, they execute against disposable, isolated PostgreSQL 18 containers via Testcontainers:
```bash
pnpm --filter @procureflow/database test
```
This guarantees:
- Complete test hermeticity (zero state bleed across test suites).
- Independent verification of fresh migration deployment (`prisma migrate deploy`).
- Real-engine constraint enforcement verification (testing actual PostgreSQL SQLSTATE `23505` and Prisma `P2002`).
- Validation of permission boundaries (proving `procureflow_app` receives SQLSTATE `42501` when attempting DDL).
