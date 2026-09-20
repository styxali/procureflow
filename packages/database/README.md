# @procureflow/database

PostgreSQL 18 database client, Prisma schema, migrations, and connection management for ProcureFlow.

---

## Architecture & Responsibilities

- **PostgreSQL 18 Authority:** Owns durable state, primary keys (UUIDv7), uniqueness, check constraints, and migration state.
- **Connection Paths:**
  - `DIRECT_DATABASE_URL`: Used by Prisma CLI (`migrate dev`, `migrate deploy`, `migrate status`) to connect directly to PostgreSQL on port 54320 as `procureflow_migrator`.
  - `DATABASE_URL`: Used by the runtime client factory (`@prisma/adapter-pg` over `pg.Pool`) to connect via PgBouncer on port 64320 as `procureflow_app`.
- **PgBouncer Multiplexing:** Transaction-level connection pooling (`pool_mode = transaction`) with prepared statement support (`max_prepared_statements > 0`).

---

## Package Scripts

- `pnpm --filter @procureflow/database generate`: Generate Prisma Client.
- `pnpm --filter @procureflow/database migrate:deploy`: Apply pending migrations via direct connection.
- `pnpm --filter @procureflow/database migrate:status`: Check migration application status.
- `pnpm --filter @procureflow/database budget:check`: Validate connection budget inequalities.
- `pnpm --filter @procureflow/database test`: Run unit tests.
- `pnpm --filter @procureflow/database test:integration`: Run disposable PostgreSQL 18 Testcontainers integration proof.
- `pnpm --filter @procureflow/database build`: Compile TypeScript to `dist/`.
