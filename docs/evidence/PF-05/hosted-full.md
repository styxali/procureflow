# Hosted Full Gate Verification Record

This document records the verification status of PF-05 across local and remote GitHub Actions CI environments.

---

## 1. Local Gate Results

All repository-owned quality gates execute completely and pass with zero errors:

| Command | Scope | Result | Details |
|---|---|---|---|
| `pnpm repo:check` | Governance, supply-chain & DB invariants | **PASS** | 10/10 check suites satisfied |
| `pnpm format:check` | Prettier code style | **PASS** | All files formatted cleanly |
| `pnpm lint` | ESLint 9 + TypeScript | **PASS** | 0 errors, 0 warnings |
| `pnpm typecheck` | TypeScript 5.9 strict composite | **PASS** | Clean build across all references |
| `pnpm test:coverage` | Monorepo unit, acceptance & Testcontainers | **PASS** | 40/40 tests passing, 100% coverage |
| `pnpm test:smoke:api`| Compiled binary TCP smoke & failure drill | **PASS** | HTTP 200, clean SIGTERM exit |
| `pnpm db:budget:check`| Connection budget arithmetic verification | **PASS** | Inequality contracts satisfied |
| `pnpm ci:quick` | Quick static gate | **PASS** | All checks pass |
| `pnpm ci:deep` | Deep runtime gate | **PASS** | Coverage, build, smoke, budget pass |
| `pnpm ci:full` | Sequential full gate | **PASS** | Clean end-to-end pass |
| `pnpm act:pr` | Local `act` Ready PR simulation | **PASS** | Evaluates Quick validation job DAG |
| `pnpm act:full` | Local `act` full dispatch simulation | **PASS** | Evaluates Quick + Deep validation job DAGs (see `act-full-output.txt`) |

---

## 2. Remote Hosted CI Status (Pending Hosted Gate)

In strict accordance with the repository authority boundary:
- **Absolute Rule:** Local automation does not execute `git`, `gh`, `hub`, or mutate `.git`.
- **Sole Authority:** Ali (@styxali) exclusively owns Git, GitHub branch pushing, PR marking, workflow triggering, and merging.

### Expected Hosted Gate Progression

1. **Draft PR Push (feat/13-postgresql-18-foundation):**
   - Workflow `.github/workflows/ci.yml` evaluates `event-pr-draft.json` conditions.
   - Both `quick` and `deep` jobs are skipped at the job condition level.
   - **Cost:** 0 runner minutes allocated.

2. **Ready for Review Transition:**
   - When marked ready, `quick` executes on a clean GitHub-hosted `ubuntu-24.04` runner.
   - `deep` is skipped.

3. **Manual Full Dispatch (`mode=full`):**
   - Maintainer can trigger `workflow_dispatch` with `mode=full` on branch `feat/13-postgresql-18-foundation` before merge.
   - `quick` runs and passes.
   - `deep` provisions an `ubuntu-24.04` runner, runs Testcontainers against real Docker daemon, compiles, and verifies smoke + budget.

4. **Post-Merge to `main`:**
   - Push event triggers `quick`, followed automatically by `deep`.
   - Issue #13 is closed only after post-merge proof on `main`.
