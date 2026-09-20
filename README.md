# ProcureFlow

ProcureFlow is a portfolio-grade e-procurement backend being built incrementally to demonstrate senior backend/platform engineering practices.

- **Conceptual Background:** ProcureFlow is related conceptually to ProcureMesh, but is built from first principles as an independent, inspectable codebase.
- **No Amazon Business APIs:** ProcureFlow intentionally does **not** integrate Amazon Business APIs.
- **Inspectable Implementation:** The repository exists as a public portfolio artifact where architectural boundaries, engineering decisions, and implementation steps are fully transparent.
- **Committed Engineering Evidence:** Raw test execution logs, negative fault drills, and risk and failure-mode review findings are treated as first-class deliverables committed alongside code.
- **Current Scope Notice:** Only currently implemented, verified capabilities are documented below. Unimplemented future capabilities are explicitly demarcated and excluded.

---

## Foundation Progress

| Milestone | Scope | Status | Reference |
|---|---|---|---|
| **PF-01** | Repository governance, CODEOWNERS, ruleset contract, squash-merge enforcement | **DONE** | [Workflow](docs/workflows/PF-01-repository-governance.md) · [ADR-0001](docs/adr/0001-adopt-trunk-based-development.md) |
| **PF-02** | TypeScript 5.9 strict composite baseline, Jest 30 + SWC, ESLint flat config, Prettier, `@procureflow/config` | **DONE** | [Workflow](docs/workflows/PF-02-typescript-quality-baseline.md) · [ADR-0002](docs/adr/0002-use-jest-with-swc.md) |
| **PF-03** | First NestJS 11 / Express API, process lifecycle, `GET /health/live`, compiled loopback TCP smoke | **DONE** | [Workflow](docs/workflows/PF-03-first-nestjs-api.md) · [ADR-0003](docs/adr/0003-use-nestjs-with-express.md) |
| **PF-04** | Staged GitHub Actions CI, 40-hex action pins, Draft PR cost elimination, local `act` simulation | **DONE** | [Workflow](docs/workflows/PF-04-staged-github-actions-ci.md) · [ADR-0004](docs/adr/0004-use-staged-github-actions-ci.md) |
| **PF-05** | PostgreSQL 18.6, PgBouncer 1.25.2, Prisma 7, reviewed migrations, Testcontainers | **DONE** | [Workflow](docs/workflows/PF-05-postgresql-18-foundation.md) · [ADR-0005](docs/adr/0005-establish-postgresql-18-foundation.md) |

---

## Current Implemented Architecture

The repository contains the following implemented components:

```
+---------------------------------------------------------------------------------------------------+
|                                     pnpm Workspace (Node 24)                                      |
+---------------------------------------------------------------------------------------------------+
       |                                      |                                      |
       v                                      v                                      v
+-----------------------------+  +-----------------------------------------+  +----------------------+
|   packages/config           |  |   apps/api                              |  |   packages/database  |
|   (@procureflow/config)     |  |   (@procureflow/api)                    |  |   (@procureflow/     |
|   - Safe env var reader     |  |   - NestJS 11 on Express                |  |    database)         |
|   - Fail-closed error type  |  |   - Liveness probe: GET /health/live    |  |   - PostgreSQL 18.6  |
|   - Dictionary injection    |  |   - HOST (0.0.0.0), PORT (3000) defaults|  |   - PgBouncer 1.25.2 |
+-----------------------------+  |   - Clean SIGTERM shutdown hooks        |  |   - Prisma 7.10.0    |
                                 +-----------------------------------------+  |   - Native UUIDv7    |
                                                                              |   - Dual routes      |
                                                                              +----------------------+
                                                                                         |
                                                                                         v
+---------------------------------------------------------------------------------------------------+
|                                      Verification Pipeline                                        |
+---------------------------------------------------------------------------------------------------+
| - scripts/repository/verify.sh   : Offline governance, supply-chain & DB invariant checks         |
| - Jest 30 + SWC                  : Monorepo acceptance, unit & Testcontainers integration testing |
| - scripts/api/smoke-compiled     : Real TCP loopback & process shutdown drills                    |
| - scripts/database/db-diagnostics: Vacuum, WAL, connection & PgBouncer pool diagnostics           |
| - .github/workflows/ci.yml       : Staged hosted CI (Quick -> Deep)                               |
| - scripts/ci/run-act.sh          : Local act workflow simulation                                  |
+---------------------------------------------------------------------------------------------------+
```

### Components Implemented Today

- **Monorepo Structure:** `pnpm` workspace protocol with strict dependency pinning and non-recursive script orchestration.
- **Runtime Baseline:** Node.js `>=24.18.0 <25` enforced via `.nvmrc` and `engines` contracts.
- **TypeScript Strict Baseline:** TypeScript 5.9.3 configured with strict type checks and composite project references (`tsconfig.base.json`, `tsconfig.build.json`).
- **Configuration Primitive (`@procureflow/config`):** Read required environment variables with explicit dictionary injection support and non-leaking error classes.
- **HTTP Application (`@procureflow/api`):** NestJS 11 application with Express HTTP adapter, adapter-neutral controllers, port validation, and lifecycle hooks.
- **Liveness Endpoint:** Single `GET /health/live` HTTP route.
- **Database Foundation (`@procureflow/database`):**
  - PostgreSQL 18.6 durable state and constraint authority.
  - Native database-owned `uuidv7()` primary keys and database-owned `updated_at` trigger.
  - Role separation: `procureflow_owner` (NOLOGIN), `procureflow_migrator` (LOGIN, DDL), `procureflow_app` (LOGIN, DML only).
  - Dual connection paths: `DIRECT_DATABASE_URL` (direct port 54320) and `DATABASE_URL` (pooled port 64320).
  - PgBouncer 1.25.2 transaction pooling (`pool_mode = transaction`, `max_prepared_statements = 100`).
  - Strict connection budget mathematical inequality validation.
  - Durability invariants: `fsync = on`, `full_page_writes = on`, `synchronous_commit = on`, `wal_level = replica`.
  - Operational diagnostics: `db:vacuum:status`, `db:wal:status`, `db:connections`, `db:pool:status`, `db:config:show`.
- **Testing Toolchain:** Jest 30 running via `@swc/jest` with native V8 code coverage.
- **Hermetic Disposable Integration Testing:** `@testcontainers/postgresql` testing fresh database migration deploy, persistence, constraint enforcement, DDL denial, bounded pool failure, vacuum drills, and WAL progression against real PostgreSQL 18 containers.
- **Supply-Chain & Governance Verifier:** Pure offline Bash verifier (`scripts/repository/verify.sh`) checking tool contracts, file integrity, action pinning, credential leaks, and database configuration invariants.
- **Staged CI Workflow:** Ephemeral GitHub-hosted Actions (`.github/workflows/ci.yml`) enforcing least privilege and staged execution.
- **Local CI Simulation:** Containerized event-driven workflow runner using `act` (`scripts/ci/run-act.sh`).

### Explicitly Excluded (Unimplemented) Components

The following architectures and technologies are **NOT** implemented:

- **No API Database Wiring:** `@procureflow/database` is not yet imported by `@procureflow/api`; no NestJS database module or service layer exists.
- **No Readiness Endpoint:** `GET /health/ready` does not exist (HTTP 404).
- **No Asynchronous Messaging:** RabbitMQ, Redis, BullMQ, or event buses.
- **No Authentication / Authorization:** OIDC, JWT verification, RBAC, or user identity.
- **No Tenancy:** Multi-tenant boundaries or Row-Level Security (RLS).
- **No Observability Stack:** OpenTelemetry Collector, Prometheus, Grafana, Loki, or Tempo.
- **No Frontend:** Next.js web application or client interfaces.
- **No AI / LLM Code:** LLM integrations, eval pipelines, or model adapters.
- **No Cloud Deployment:** Azure PostgreSQL cloud provisioning, HA failover, or read replicas.
- **No Amazon APIs:** Amazon Business integrations or partner punchout APIs.

---

## Current HTTP Surface

### `GET /health/live`

- **Status:** HTTP 200 OK
- **Content-Type:** `application/json; charset=utf-8`
- **Payload:**
  ```json
  {
    "status": "ok",
    "service": "procureflow-api"
  }
  ```

### Design Contracts

- **Liveness Only:** `GET /health/live` asserts solely that the Node process is running and the NestJS HTTP server accepts connections.
- **Zero External Dependencies:** The endpoint does not touch databases, caches, or network peers.
- **No Authentication:** Public endpoint intended for container orchestration and process monitors.
- **Readiness Intentionally Not Implemented:** `GET /health/ready` does not exist and returns `HTTP 404`. Readiness probes will be introduced only when real external dependencies (e.g., PostgreSQL in PF-05) exist to probe.

---

## Quick Start

### Prerequisites

- Node.js 24.18.0 (managed via `nvm`)
- pnpm 11.15.1

### Setup & Baseline Verification

```bash
# Switch to pinned Node version
nvm use

# Install dependencies strictly from lockfile
pnpm install --frozen-lockfile

# Execute full repository quality gate (repo check, format, lint, typecheck, coverage, build, API smoke)
pnpm check
```

### Focused Local Commands

```bash
# Run quick static validation gate (governance verifier, Prettier check, ESLint, TypeScript check)
pnpm ci:quick

# Run deep runtime validation gate (Jest coverage, production build, compiled process smoke)
pnpm ci:deep

# Run full sequential validation gate
pnpm ci:full

# Run standalone compiled API loopback TCP smoke test
pnpm test:smoke:api
```

### API Package Commands

These commands target `apps/api` via the workspace filter:

```bash
# Build production JavaScript to apps/api/dist/
pnpm --filter @procureflow/api build

# Start the compiled API server (requires prior build)
pnpm --filter @procureflow/api start

# Run in-process Jest tests for the API
pnpm --filter @procureflow/api test
```

### Database Package & Operational Commands

ProcureFlow manages local PostgreSQL 18 and PgBouncer lifecycles through explicit repository commands:

```bash
# Start local PostgreSQL 18.6 and PgBouncer 1.25.2 in Docker Compose
pnpm db:up

# Wait for database readiness (port 54320)
pnpm db:wait

# Generate type-safe Prisma Client (src/generated/prisma)
pnpm db:generate

# Deploy reviewed SQL migrations using direct migrator connection
pnpm db:migrate:deploy

# Inspect migration application status
pnpm db:migrate:status

# Verify connection budget inequalities
pnpm db:budget:check

# Inspect PostgreSQL and PgBouncer operational diagnostics
pnpm db:config:show     # View redacted configuration & budget baseline
pnpm db:connections     # Active sessions from pg_stat_activity
pnpm db:pool:status     # PgBouncer pool sizing & mode
pnpm db:vacuum:status   # MVCC live/dead tuples & freeze age
pnpm db:wal:status      # WAL generation, full page images & checkpoint settings

# Tear down local database containers
pnpm db:down
```

---

## Quality and CI Model

### Local Execution Gates

Local developers run repository-owned scripts that mirror continuous integration:

1. **Repository Verification (`pnpm repo:check`):** Validates required files, shell syntax, exact dependency pins, text invariants, CI action hashes, database invariants, and scans for secret files.
2. **Code Formatting (`pnpm format:check`):** Verifies formatting across configuration and source files.
3. **Linting (`pnpm lint`):** Runs ESLint 9 with TypeScript rules.
4. **Type Checking (`pnpm typecheck`):** Executes `tsc --build --noEmit` across composite project references.
5. **Coverage Proof (`pnpm test:coverage`):** Runs Jest 30 with native V8 coverage reporting and `--runInBand` container isolation.
6. **Production Build (`pnpm build`):** Compiles TypeScript into deployable JavaScript in `dist/`.
7. **Process Smoke Test (`pnpm test:smoke:api`):** Executes `scripts/api/smoke-compiled.mjs` against compiled binaries.
8. **Connection Budget Proof (`pnpm db:budget:check`):** Asserts arithmetic connection limits across PostgreSQL, PgBouncer, and application pools.

### Staged CI Workflow (`.github/workflows/ci.yml`)

ProcureFlow uses a single authoritative staged GitHub Actions workflow:

| Trigger Event | Executed Jobs | Runner Compute Allocated | Rationale |
|---|---|---|---|
| **Draft Pull Request** | All jobs skipped | **0 runner minutes** | Eliminates wasted compute while work is in progress |
| **Ready Pull Request** | `quick` only | 1 `ubuntu-24.04` runner | Inexpensive static gate for pre-merge code review |
| **Push to `main`** | `quick` then `deep` | Sequential runners upon Quick pass | Authoritative post-merge trunk verification |
| **Manual Dispatch (`mode=quick`)** | `quick` only | 1 `ubuntu-24.04` runner | On-demand fast check from the GitHub Actions UI |
| **Manual Dispatch (`mode=full`)** | `quick` then `deep` | Sequential runners upon Quick pass | On-demand deep check from the GitHub Actions UI |

### CI Security & Cost Invariants

- **Ephemeral Hosted Runners:** All CI jobs execute exclusively on GitHub-hosted `ubuntu-24.04` virtual machines. There is zero reliance on self-hosted runners for pull requests.
- **Immutable Action SHAs:** Third-party GitHub Actions are pinned to full 40-character commit hashes (`actions/checkout@3d3c42e5...`, `pnpm/setup@703c5262...`, `actions/setup-node@82076278...`). Moving tags (`@v7`, `@latest`) are rejected fail-closed by `scripts/repository/verify.sh`.
- **Least-Privilege Token:** Top-level workflow permissions are locked to `contents: read`. Elevated scopes (`write-all`, `id-token: write`) are strictly prohibited.
- **Credential Isolation:** Checkout configures `persist-credentials: false` to ensure installation tokens are not written to `.git/config`.
- **Frozen Lockfile:** Remote installations use `pnpm install --frozen-lockfile`.
- **Concurrency Control:** Obsolete in-flight runs on updated branches are automatically cancelled via `concurrency: cancel-in-progress: true`.
- **Local `act` Simulation:** Developers can simulate workflow dispatch and PR event conditions locally before pushing (`scripts/ci/run-act.sh` / `pnpm act:*`). *Note: `act` provides rapid local feedback but is not identical to GitHub-hosted runner virtualization.*

For complete operational details, see the [Continuous Integration Guide](docs/guides/continuous-integration.md) and [ADR-0004](docs/adr/0004-use-staged-github-actions-ci.md).

---

## Testing & Committed Evidence

Current verification includes:

- **40 Tests Passing:** In-process unit, acceptance, and real-PostgreSQL Testcontainers integration tests passing across all packages.
- **100% Monorepo Surface Coverage:** 100% statement, branch, function, and line coverage across `@procureflow/config`, `@procureflow/api`, and `@procureflow/database`.
- **PostgreSQL 18 Constraint Authority:** Proves PostgreSQL index uniqueness rejection with both Prisma `P2002` and native SQLSTATE `23505`.
- **Runtime Least-Privilege DDL Denial:** Proves the runtime application role (`procureflow_app`) receives SQLSTATE `42501` (permission denied) when attempting schema mutations.
- **Bounded Pool Failure Drill:** Proves client acquisition timeout when the connection pool is saturated, followed by clean recovery.
- **MVCC & Vacuum Churn Drill:** Proves dead-tuple generation, manual `VACUUM (ANALYZE)` execution, and transaction ID freeze age observation.
- **WAL Progression Drill:** Proves authoritative durability settings (`fsync = on`, `full_page_writes = on`, `synchronous_commit = on`) and WAL record progression after committed transactions.
- **Open Handle Cleanliness:** Proves complete cleanup of database connections and timer handles without `--forceExit`.
- **Compiled TCP Smoke Proof:** Real loopback HTTP request against `apps/api/dist/main.js` running on an ephemeral port.
- **SIGTERM Shutdown Proof:** Proves graceful listener cleanup and process exit upon receiving termination signals.

### Why Evidence is Committed

Engineering proof artifacts are committed directly under [`docs/evidence/`](docs/evidence/):

- **[PF-01 Evidence](docs/evidence/PF-01/):** Repository governance verification, squash-merge enforcement, and limitation records.
- **[PF-02 Evidence](docs/evidence/PF-02/):** Red/green/refactor TDD cycles, V8 coverage output, and negative strictness probes.
- **[PF-03 Evidence](docs/evidence/PF-03/):** In-process acceptance logs, compiled TCP smoke output, SIGTERM lifecycle proof, and bootstrap failure drill outputs.
- **[PF-04 Evidence](docs/evidence/PF-04/):** Staged CI verification, local `act` simulation runs across draft/ready/manual modes, and negative action pin verification logs.
- **[PF-05 Evidence](docs/evidence/PF-05/):** PostgreSQL 18.6 & PgBouncer 1.25.2 image identities, architecture, connection budget proof, RED integration failure, GREEN persistence output, duplicate constraint proofs (P2002 & 23505), runtime DDL denial, pool failure, vacuum drill, WAL progression, migration deploy/status, and negative migration history probe.

Committing evidence ensures architectural decisions and quality claims are auditable in version control rather than lost in ephemeral CI logs.

---

## Repository Layout

Meaningful current directories:

```
procureflow/
├── .github/
│   └── workflows/ci.yml       # Authoritative staged GitHub Actions CI workflow
├── apps/
│   └── api/                   # @procureflow/api (NestJS 11 + Express HTTP service)
├── packages/
│   ├── config/                # @procureflow/config (safe environment variable parsing)
│   └── database/              # @procureflow/database (PostgreSQL 18, PgBouncer, Prisma, migrations)
├── infra/
│   ├── postgres/              # PostgreSQL 18 configuration, pg_hba, and idempotent role bootstrap
│   └── pgbouncer/             # PgBouncer 1.25.2 transaction pool configuration and auth list
├── scripts/
│   ├── api/                   # Compiled API smoke runner and negative drills
│   ├── ci/                    # Local act simulation script and event fixtures
│   ├── database/              # Database operational diagnostics (vacuum, wal, pool, wait)
│   ├── github/                # Repository governance application script
│   └── repository/            # Pure offline governance and baseline verifier
└── docs/
    ├── adr/                   # Architecture Decision Records (0001 - 0005)
    ├── evidence/              # Committed test logs, smoke outputs, and review records (PF-01 - PF-05)
    ├── guides/                # GitHub workflow, CI, Database Development, and Operations guides
    └── workflows/             # Formal milestone specifications (PF-01 - PF-05)
```

---

## Engineering Principles

- **Small, Reviewable PRs:** Changes land on trunk through short-lived, issue-linked branches.
- **Explicit Invariants:** Contracts are verified fail-closed by deterministic offline scripts.
- **Strict Tooling Contracts:** Exact package pinning with zero unconstrained dependencies.
- **Test-Driven Development:** Behavioral additions begin with verified failing tests and committed red/green/refactor cycles.
- **Real Process Proof:** In-process unit/acceptance tests are complemented by out-of-process compiled binary smoke testing.
- **Database Authority:** PostgreSQL owns state, constraints, and identity; Prisma maps and queries.
- **Separation of Concerns:** Direct connections for migrations, transactional pooling for runtime queries.
- **Supply-Chain Immutability:** Remote CI actions are pinned to 40-hex commit hashes.
- **Least-Privilege Security:** Workflows run with read-only repository permissions; application runtime runs with DML-only privileges.
- **Maintainer Git Authority:** The maintainer exclusively executes all Git/GitHub operations (`git`, `gh`, branch management, settings, PR merges) to preserve strict repository history and release control.
- **No Fabricated Claims:** Unimplemented architecture and performance claims are never presented as existing.

---

## Next Step

The next planned foundation slice is:

- **PF-06 — NestJS Database Integration, /health/ready, and Organization Domain Service**
