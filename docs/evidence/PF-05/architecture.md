# PF-05 Database Architecture & Authority Model

## 1. Authority Separation

| Responsibility | Authority Owner | Implementation Detail |
|---|---|---|
| **Durable State & Constraints** | **PostgreSQL 18** | Primary keys, NOT NULL, UNIQUE indexes, check constraints, schema objects, transaction isolation |
| **Object-Relational Mapping** | **Prisma 7** | Client query interface, type definitions, migration generation |
| **Connection Pooling & Admission** | **PgBouncer 1.25** | Transaction-level connection multiplexing, server connection bounding, client queueing |
| **Client Process Pooling** | **node-postgres (pg.Pool)** | Per-application instance connection reuse, connection acquisition timeout |
| **Migration Execution** | **Prisma CLI / Migrator** | Direct path to PostgreSQL (`DIRECT_DATABASE_URL`), bypasses PgBouncer |

---

## 2. Connection Paths

### A. Direct Migration Path (`DIRECT_DATABASE_URL`)
- **Consumer:** Prisma CLI (`prisma migrate dev`, `prisma migrate deploy`, `prisma migrate status`)
- **Port:** Local host `54320` -> Container PostgreSQL `5432`
- **Identity:** `procureflow_migrator` (member of `procureflow_owner`, granted DDL privileges)
- **Rationale:** Schema migrations require session-level locking, transactional DDL, advisory locks, and bypass transaction pooling.

### B. Runtime Pooled Path (`DATABASE_URL`)
- **Consumer:** `@procureflow/database` runtime client (`@prisma/adapter-pg` over `pg.Pool`)
- **Port:** Local host `64320` -> Container PgBouncer `6432` -> Container PostgreSQL `5432`
- **Identity:** `procureflow_app` (DML only: SELECT, INSERT, UPDATE, DELETE; NO DDL)
- **Rationale:** Application workloads consist of short-lived transactions. PgBouncer transaction pooling multiplexes many application connections into a bounded server pool.

---

## 3. Role Hierarchy & Privilege Boundary

```
            +---------------------------+
            |      postgres (root)      |  (Bootstrap superuser, local init only)
            +---------------------------+
                         |
                         v
            +---------------------------+
            |     procureflow_owner     |  (NOLOGIN, owns database, schemas, tables)
            +---------------------------+
               ^                     ^
               | (member of)         | (DML grant only)
+-----------------------------+   +-----------------------------+
|    procureflow_migrator     |   |       procureflow_app       |
| (LOGIN, DDL on schema)      |   | (LOGIN, DML only, NO DDL)   |
| Used by DIRECT_DATABASE_URL |   | Used by DATABASE_URL        |
+-----------------------------+   +-----------------------------+
```
