# PF-05 Finding Resolution

This document records the resolution of all findings identified during the PF-05 risk and failure-mode review.

---

## Resolved Findings

### 1. PF05-REV-001: PostgreSQL 18 `pg_stat_wal` Column Schema Drift
- **Issue:** PostgreSQL 18 removed `wal_write` and `wal_sync` from `pg_stat_wal` (moving them to `pg_stat_io`). The initial diagnostic script errored with `column "wal_write" does not exist`.
- **Fix:** Refactored `runWalStatus()` in `scripts/database/db-diagnostics.mjs` to target verified PostgreSQL 18 columns: `wal_records`, `wal_fpi`, `wal_bytes`, `wal_buffers_full`, and `stats_reset`.
- **Verification:** Executed `pnpm db:wal:status` successfully against live PostgreSQL 18.6 container with clean table output.

### 2. PF05-REV-002: Parallel Container Thrashing & Stats Eventual Consistency
- **Issue:** Concurrent Testcontainer initialization caused occasional timing delays in stats flushes for `pg_stat_wal`.
- **Fix:**
  - Configured `--runInBand` on `test:coverage` and database package test runners to ensure sequential container execution.
  - Added `SELECT pg_stat_force_next_flush();` prior to reading `pg_stat_wal` in `test/wal-drill.e2e-spec.ts`.
- **Verification:** All 13 test suites (40 tests) pass consistently in ~40 seconds with 100% coverage.

### 3. PF05-REV-003: ESLint `no-unsafe-assignment` in Test Matchers
- **Issue:** Using `expect.stringContaining` and `expect.stringMatching` inside `expect().rejects.toMatchObject({...})` produced 7 ESLint errors due to unsafe `any` assignments.
- **Fix:** Replaced loose `toMatchObject` calls across `test/database-persistence.e2e-spec.ts`, `test/pool-bounded-failure.e2e-spec.ts`, and `test/red-migration.e2e-spec.ts` with explicit, strongly-typed error catching and assertions on `code` and `message`.
- **Verification:** `pnpm lint` passes with 0 warnings and 0 errors.

### 4. PF05-REV-004: Dual-Budget Model Separation
- **Issue:** The original connection budget treated application pool connections 1:1 as PostgreSQL backend slots, ignoring PgBouncer transaction-mode multiplexing and server pool multiplicity.
- **Fix:** Re-architected `packages/database/src/budget.ts` into two separate, mathematically sound budgets:
  1. Client Admission Budget: `instances * app_pool + operational + headroom <= pgbouncer_max_client_conn`.
  2. PostgreSQL Backend Budget: `sum(server_pool_max) + direct_migrator + operational + headroom <= regular_postgres_slots` (where `regular_slots = max_connections - superuser_reserved - reserved`).
- **Verification:** Added 11 deterministic unit tests in `budget.spec.ts` proving scaling behavior, multiplexing invariants, pool multiplicity, and negative fail-closed paths.

### 5. PF05-REV-005: Schema Object Ownership Enforcement
- **Issue:** `procureflow_owner` was defined in `01-init-roles-and-db.sh` but migrations executed without `SET ROLE procureflow_owner;`, leaving objects owned directly by `procureflow_migrator`.
- **Fix:** Added `SET ROLE procureflow_owner;` and `RESET ROLE;` to `packages/database/prisma/migrations/20260919000000_init_organizations/migration.sql`.
- **Verification:** Added explicit tests in `test/database-persistence.e2e-spec.ts` confirming `tableowner = 'procureflow_owner'` on `organizations`, `funcowner = 'procureflow_owner'` on `update_organizations_updated_at`, and full DDL denial (CREATE, ALTER, DROP) for `procureflow_app`.

### 6. PF05-REV-006: Single Authority for `updated_at`
- **Issue:** `packages/database/prisma/schema.prisma` declared `@updatedAt` while a PostgreSQL `BEFORE UPDATE` trigger independently managed `updated_at`, creating competing update authority.
- **Fix:** Removed `@updatedAt` from `schema.prisma`, establishing the PostgreSQL database trigger as the single, authoritative updater across all database writers.
- **Verification:** Regenerated Prisma client, verified `test/database-persistence.e2e-spec.ts` passes with database trigger driving timestamp updates, and added static verification check in `verify.sh`.

### 7. PF05-REV-007: PgBouncer Auth File Security
- **Issue:** `infra/pgbouncer/userlist.txt` was tracked in Git with plaintext credentials.
- **Fix:** Created non-secret `infra/pgbouncer/userlist.txt.template` with placeholders, added `infra/pgbouncer/userlist.txt` to `.gitignore`, and created `scripts/database/generate-pgbouncer-auth.mjs` to generate the runtime auth file with 0600 permissions.
- **Verification:** Verified `verify.sh` validates template existence and `.gitignore` coverage.

### 8. PF05-REV-008: Explicit Prisma Generation in Clean Quick Gate
- **Issue:** Hosted run 35503010825 failed in Quick validation on a fresh runner because `packages/database/src/generated` was untracked (as intended by `.gitignore`) and `ci:quick` executed `eslint .` before generating the Prisma client, triggering 43 unresolved type and unsafe member access errors.
- **Fix:** Added `pnpm run db:generate` directly into `ci:quick` prior to `lint` and `typecheck` (`pnpm run repo:check && pnpm run format:check && pnpm run db:generate && pnpm run lint && pnpm run typecheck`). Added `**/src/generated/**` to `eslint.config.mjs` ignores and `.prettierignore`.
- **Verification:** Verified offline generation requires no database connection. Deleted `packages/database/src/generated`, reproduced the exact 43 lint errors, and confirmed `pnpm install --frozen-lockfile && pnpm ci:quick` succeeds on a fresh workspace.

### 9. PF05-REV-009: Independent Prisma Generation in Deep Gate
- **Issue:** Hosted run 35503521038 succeeded on Quick, but Deep failed because Quick and Deep run in separate runner VMs with fresh clones. `ci:deep` did not invoke `db:generate` prior to `test:coverage`, causing Jest to fail resolving `./generated/prisma/client.js`.
- **Fix:** Updated `ci:deep` in `package.json` to prefix with `pnpm run db:generate` (`pnpm run db:generate && pnpm run test:coverage && pnpm run build && pnpm run test:smoke:api && pnpm run db:budget:check`), ensuring both Quick and Deep are independently self-sufficient from a fresh checkout.
- **Verification:** Deleted `packages/database/src/generated/`, executed `pnpm install --frozen-lockfile && pnpm ci:deep`, and verified all 13 suites, 49 tests, 100% monorepo coverage, and post-build gates passed.

---

## Verification Summary

All 9 identified findings were resolved with deterministic proofs. Zero open blockers or unaddressed items remain.
