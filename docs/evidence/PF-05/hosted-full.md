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

## 2. Remote Hosted CI Status

In strict accordance with the repository authority boundary:
- **Absolute Rule:** Local automation does not execute `git`, `gh`, `hub`, or mutate `.git`.
- **Sole Authority:** Ali (@styxali) exclusively owns Git, GitHub branch pushing, PR marking, workflow triggering, and merging.

### Hosted Run 35503010825 (Quick Validation Failure)

- **Event:** `workflow_dispatch` with `mode=full` on PR #15 branch `feat/13-postgresql-18-foundation-complete`.
- **Run ID:** `35503010825`
- **Result:** `Quick Validation` failed (exit code 1).
- **Exact Root Cause:**
  - `packages/database/src/generated/` is untracked by `.gitignore` (intended design).
  - Clean remote runner environment ran `pnpm install --frozen-lockfile` without implicitly running `prisma generate`.
  - `ci:quick` executed `eslint .` before generating the client.
  - Consumer files importing from `./generated/prisma/client.js` produced 43 unresolved type and unsafe member access errors.
- **Local Reproduction & Fix:**
  - Updated `ci:quick` in `package.json` to explicitly run `pnpm run db:generate` before `lint` and `typecheck`.
  - Added `**/src/generated/**` to `eslint.config.mjs` `ignores` and `.prettierignore`.

### Hosted Run 35503521038 (Deep Validation Independence Failure)

- **Event:** `workflow_dispatch` with `mode=full` on PR #15 branch `feat/13-postgresql-18-foundation-complete`.
- **Run ID:** `35503521038`
- **Result:**
  - `Quick Validation` **PASSED** in 57s.
  - `Deep Validation` **FAILED** (exit code 1).
- **Exact Root Cause:**
  - Quick and Deep are independent GitHub Actions runner jobs executing on separate `ubuntu-24.04` virtual machines.
  - The Deep runner performs its own clean clone and `pnpm install --frozen-lockfile`.
  - `ci:deep` executed `pnpm run test:coverage` without first generating the Prisma client.
  - Jest failed with `Could not locate module ./generated/prisma/client.js` across 5 suites (`database-persistence`, `red-migration`, `open-handles`, `client`, `index`).
- **Correction:**
  - Made `ci:deep` independently self-sufficient from a fresh checkout by prefixing with `pnpm run db:generate`:
    ```json
    "ci:deep": "pnpm run db:generate && pnpm run test:coverage && pnpm run build && pnpm run test:smoke:api && pnpm run db:budget:check"
    ```
  - Verified clean reproduction: deleted `packages/database/src/generated/`, executed `pnpm install --frozen-lockfile && pnpm ci:deep`, and verified all 13 suites, 49 tests, 100% coverage, build, API smoke, and connection budget check passed.
  - Verified clean `pnpm ci:quick` after deleting `src/generated/`.
  - Verified clean `pnpm check`.
- **Hosted Status:** Correction verified locally; pending re-run by human maintainer. Hosted success is not yet claimed.

---

## 3. Expected Hosted Gate Progression

1. **Draft PR Push (feat/13-postgresql-18-foundation-complete):**
   - Workflow `.github/workflows/ci.yml` evaluates draft PR condition: skips all jobs.
   - **Cost:** 0 runner minutes allocated.

2. **Ready for Review Transition:**
   - `quick` executes on clean GitHub-hosted `ubuntu-24.04` runner: verifies governance, formats, generates Prisma client offline, lints, and typechecks.
   - `deep` is skipped.

3. **Manual Full Dispatch (`mode=full`):**
   - `quick` passes.
   - `deep` provisions an `ubuntu-24.04` runner, runs Testcontainers against real Docker daemon, compiles, and verifies smoke + budget.

4. **Post-Merge to `main`:**
   - Push event triggers `quick`, followed automatically by `deep`.
   - Issue #13 is closed only after post-merge proof on `main`.
