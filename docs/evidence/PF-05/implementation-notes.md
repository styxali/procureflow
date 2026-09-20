# PF-05 Implementation Notes

**Date:** Sun Sep 20 00:30:00 +01 2026
**Issue:** #13
**Branch:** `feat/13-postgresql-18-foundation`

---

## 1. Dual Connection-Budget Model & Multiplexing Semantics

ProcureFlow enforces two distinct connection budgets representing different boundaries in the connection topology:

```text
Application pg.Pool (Client instances)
    ──► PgBouncer Client Admission Budget (Front-Door Admission)
            ──► PgBouncer Server Pool (per database/user)
                    ──► PostgreSQL Backend Slots Budget (Server-Side Capacity)
```

### A. Client / PgBouncer Admission Budget
Application client connections terminate at PgBouncer and consume PgBouncer client sockets, not PostgreSQL backend processes:
```text
application_client_connections = application_instances * application_pool_max

Constraint:
application_client_connections
  + operational_pgbouncer_clients
  + client_safety_headroom
  <= pgbouncer_max_client_conn
```
- **Baseline:** $2 \text{ instances} \times 10 \text{ pool} + 10 \text{ operational} + 10 \text{ headroom} = 40 \le 100 \text{ max\_client\_conn}$.
- **Surplus:** 60 client slots (admits scaling up to 8 application instances without changing backend slots).

### B. PostgreSQL Backend Slot Budget
PostgreSQL allocates backend process memory per connection slot:
```text
regular_postgres_slots =
    max_connections
    - superuser_reserved_connections
    - reserved_connections

For each PgBouncer database/user server pool:
server_pool_max = pool_size + reserve_pool_size
(min_pool_size is an idle floor within pool_size; it is not additive capacity)

Constraint:
sum(server_pool_max across all pools)
  + migrator_direct_connections
  + operational_direct_connections
  + backend_safety_headroom
  <= regular_postgres_slots
```
- **Baseline:** $60 \text{ max} - 3 \text{ superuser} - 2 \text{ reserved} = 55 \text{ regular slots}$.
- **Demand:** $20 \text{ (server pool max)} + 5 \text{ (migrator direct)} + 5 \text{ (operational direct)} + 10 \text{ (headroom)} = 40 \le 55 \text{ regular slots}$.
- **Surplus:** 15 regular backend slots.
- **Multiplexing Invariant:** Scaling application instances multiplies client connections at PgBouncer, leaving PostgreSQL backend slot demand fixed at 20.

---

## 2. Real Role Separation & Object Ownership

The database role hierarchy implements true separation of duties:

| Role | Login | Purpose & Scope | Ownership & Privileges |
|---|---|---|---|
| `procureflow_owner` | `NOLOGIN` | Schema and object owner | Owns database `procureflow`, schema `public`, tables, functions, and triggers. |
| `procureflow_migrator` | `LOGIN` | DDL and migration executor | Member of `procureflow_owner`. Executes migrations with `SET ROLE procureflow_owner;` so all created objects belong to `procureflow_owner`. |
| `procureflow_app` | `LOGIN` | Runtime application DML | Granted `USAGE` on schema `public` and `SELECT, INSERT, UPDATE, DELETE` on tables via `ALTER DEFAULT PRIVILEGES`. Zero DDL privileges. Cannot alter or drop tables. |

### Verification:
1. `SELECT tableowner FROM pg_tables WHERE schemaname = 'public' AND tablename = 'organizations';` -> `procureflow_owner`.
2. `SELECT r.rolname FROM pg_proc p JOIN pg_roles r ON p.proowner = r.oid WHERE p.proname = 'update_organizations_updated_at';` -> `procureflow_owner`.
3. Probes with `procureflow_app` attempting `CREATE TABLE`, `ALTER TABLE`, or `DROP TABLE` fail-closed with SQLSTATE `42501` (insufficient privilege / must be owner).
4. `procureflow_migrator` successfully executes DDL under `SET ROLE procureflow_owner;` and resets session role via `RESET ROLE;`.

---

## 3. PgBouncer Authentication File Security

To prevent secret leakage in public repositories:
- The committed file is `infra/pgbouncer/userlist.txt.template`, containing non-secret placeholder variables (`"${PROCUREFLOW_APP_PASSWORD}"`, `"${POSTGRES_PASSWORD}"`).
- The runtime auth file `infra/pgbouncer/userlist.txt` is generated on demand via `scripts/database/generate-pgbouncer-auth.mjs` with restricted file permissions (`0600`).
- `infra/pgbouncer/userlist.txt` is ignored by Git in `.gitignore` (with `!infra/pgbouncer/userlist.txt.template` explicitly tracked).
- Governance script `scripts/repository/verify.sh` verifies that the template exists, the template contains no usable passwords, and the generated runtime file is properly ignored.

---

## 4. Image Reproducibility & Provenance Policy

Container image identity policies have been aligned to factual Docker semantics:
- Exact patch tags (`postgres:18.6-bookworm`, `pgbouncer/pgbouncer:1.25.2`) are documented as **VERSION-PINNED** rather than immutable, acknowledging that Docker tags are mutable pointers.
- Resolved multi-architecture manifest digests are recorded in evidence from the active Docker runtime:
  - `postgres:18.6-bookworm`: `sha256:3725f4e2499eef5134592b3b4ab79a543ed7f8e533b05b5b637af926630f6650` (Official Docker Library).
  - `pgbouncer/pgbouncer:1.25.2`: `sha256:c0c55b277858ca308eb5df7baf8b83fbaea60b2c666604f29d8fe25e9decac68` (Community Docker Hub distribution).

---

## 5. Single `updated_at` Authority

To eliminate conflicting dual timestamp ownership:
- Removed `@updatedAt` directive from Prisma schema (`packages/database/prisma/schema.prisma`).
- The PostgreSQL `BEFORE UPDATE` trigger (`update_organizations_updated_at`) serves as the single, authoritative source of truth for timestamp mutation.
- Verified in database persistence integration tests that updates without application-supplied timestamps increment `updated_at` reliably.

---

## 6. Verification Summary

| Gate / Command | Result | Coverage / Notes |
|---|---|---|
| `pnpm repo:check` | **PASS** | Governance, structure, and database invariant checks |
| `pnpm format:check` | **PASS** | Prettier code style validation |
| `pnpm lint` | **PASS** | ESLint TypeScript strict type-aware rules |
| `pnpm typecheck` | **PASS** | TypeScript compiler check (`tsc --build --noEmit`) |
| `pnpm db:budget:check` | **PASS** | Assert dual connection budget validity |
| `jest src/` (Unit Tests) | **PASS** | 24 tests passed, 100% statement/branch/line coverage |
| `jest test/` (Integration Tests) | **PASS** | 25 integration tests passed across PG18 Testcontainers |
| `pnpm test:integration` | **PASS** | Root integration test alias verified (6 suites, 16 tests) |
| `test:open-handles` | **PASS** | Zero dangling connection handles (`--forceExit=false`) |
| `test:smoke:api` | **PASS** | Compiled NestJS HTTP bootstrap & graceful shutdown |
| `pnpm ci:deep` | **PASS** | Deep verification suite with 100% total coverage (with Compose down) |
| `pnpm check` | **PASS** | Full clean CI gate pass (`ci:quick` + `ci:deep`) |

---

## 7. Clean-Workspace Explicit Prisma Generation in Quick Gate

- **Finding (PF05-REV-008):** In hosted run 35503010825, Quick validation failed on a fresh runner because `packages/database/src/generated/` is untracked by Git (`.gitignore`). Running `pnpm install --frozen-lockfile` did not generate the Prisma client before `ci:quick` invoked `eslint .`, yielding 43 type resolution and unsafe member access errors.
- **Resolution:**
  - Integrated `pnpm run db:generate` into `ci:quick` prior to `lint` and `typecheck`:
    ```json
    "ci:quick": "pnpm run repo:check && pnpm run format:check && pnpm run db:generate && pnpm run lint && pnpm run typecheck"
    ```
  - Added `**/src/generated/**` to `eslint.config.mjs` `ignores` and `.prettierignore`.
  - Added `packages/*/src/generated` to root `clean` script.
  - Verified `pnpm run db:generate` operates offline without requiring PostgreSQL or Docker.
  - Verified clean execution: removed `packages/database/src/generated`, executed `pnpm install --frozen-lockfile && pnpm ci:quick`, and verified clean pass.

---

## 8. Independent Self-Sufficiency of Deep Gate in Multi-Job CI

- **Finding (PF05-REV-009):** In hosted run 35503521038, Quick passed but Deep failed because Quick and Deep execute in separate GitHub Actions runner virtual machines with separate checkouts. Deep ran `pnpm ci:deep` directly without first generating the Prisma client, failing Jest module resolution for `./generated/prisma/client.js`.
- **Resolution:**
  - Updated `ci:deep` in `package.json` to prefix with `pnpm run db:generate`:
    ```json
    "ci:deep": "pnpm run db:generate && pnpm run test:coverage && pnpm run build && pnpm run test:smoke:api && pnpm run db:budget:check"
    ```
  - Both `ci:quick` and `ci:deep` are now independently self-sufficient from a fresh checkout.
  - Verified clean independent execution: deleted `packages/database/src/generated/`, executed `pnpm install --frozen-lockfile && pnpm ci:deep`, and verified clean pass across all 13 suites, 49 tests, 100% coverage, build, API smoke, and DB budget check.
