# Continuous Integration Guide

This guide details the staged Continuous Integration (CI) model for ProcureFlow, covering local execution, `act` container simulation, and remote GitHub-hosted validation.

---

## 1. Architecture Overview

ProcureFlow follows a **staged CI model** designed to balance rapid developer feedback, supply-chain security, and cost control:

- **Quick Stage:** Inexpensive, deterministic static checks (repository verification, code formatting, ESLint, TypeScript typecheck).
- **Deep Stage:** Comprehensive runtime verification (Jest unit & acceptance tests with coverage thresholds, TypeScript production build, compiled Node.js loopback TCP API smoke test).
- **Full Stage:** Sequential composition of Quick followed by Deep.

---

## 2. Direct Local Execution

All CI validation is powered by repository-owned scripts declared in `package.json`. These commands execute the exact same logic locally as in CI:

### `pnpm ci:quick`
Runs the fast deterministic static gate:
1. `pnpm run repo:check` (offline repository governance & file integrity verification)
2. `pnpm run format:check` (Prettier code style check)
3. `pnpm run lint` (ESLint flat config rules)
4. `pnpm run typecheck` (`tsc --build --noEmit`)

### `pnpm ci:deep`
Runs the runtime verification and compiled process proof:
1. `pnpm run test:coverage` (Jest coverage across all packages with V8 provider)
2. `pnpm run build` (production build to `dist/`)
3. `pnpm run test:smoke:api` (real TCP compiled process smoke test with `SIGTERM` and bootstrap failure drills)

### `pnpm ci:full`
Executes `pnpm ci:quick` followed by `pnpm ci:deep`.

---

## 3. Local Simulation via `act`

ProcureFlow includes a local simulation suite using [`nektos/act`](https://github.com/nektos/act) to simulate GitHub Actions workflow scheduling without pushing commits.

### Available Commands
- `pnpm act:list`: Inspect the parsed workflow jobs and trigger events from `.github/workflows/ci.yml`.
- `pnpm act:draft`: Simulate a Draft Pull Request event (verifies that all runner jobs are skipped).
- `pnpm act:pr`: Simulate a Ready Pull Request event (verifies that `quick` runs and `deep` is skipped).
- `pnpm act:quick`: Simulate manual `workflow_dispatch` with `mode=quick` (verifies `quick` runs and `deep` is skipped).
- `pnpm act:full`: Simulate manual `workflow_dispatch` with `mode=full` (verifies `quick` runs, then `deep` runs).

### Important Limitations of `act`
1. **Simulation Only:** `act` is a local feedback tool, not a substitute for remote GitHub-hosted runner proof. Differences in Docker networking, filesystem mounts, and runner environments mean final acceptance must always come from GitHub Actions.
2. **Apple Silicon Architecture:** On Apple Silicon (macOS arm64), `scripts/ci/run-act.sh` automatically supplies `--container-architecture linux/amd64` to prevent emulation incompatibilities.

---

## 4. Remote Execution Model

The authoritative workflow (`.github/workflows/ci.yml`) runs on GitHub-hosted `ubuntu-24.04` runners (pinned to avoid runner image drift).

| Trigger Event | Stage Execution | Rationale |
|---|---|---|
| **Draft Pull Request** | **Jobs Skipped** (0 runners allocated) | Keeps runner costs near zero while work is in progress. |
| **Ready Pull Request** | **Quick Only** | Fast, inexpensive gate for code review before merge. |
| **Push to `main`** | **Quick then Deep** | Authoritative verification of trunk integrity post-merge. |
| **Manual Dispatch (`mode=quick`)** | **Quick Only** | On-demand fast check from the GitHub Actions UI. |
| **Manual Dispatch (`mode=full`)** | **Quick then Deep** | On-demand complete verification from the GitHub Actions UI. |

*Note on `workflow_dispatch`:* Manual dispatch becomes available in the GitHub Actions UI once `.github/workflows/ci.yml` is merged into the default (`main`) branch.

---

## 5. Security Invariants

1. **Least Privilege:** Top-level permissions are strictly locked to `contents: read`. No write permissions are granted.
2. **Immutable Action Pins:** Every third-party GitHub Action reference is pinned to a verified 40-character commit hash (`actions/checkout` v7.0.1, `actions/setup-node` v7.0.0, `pnpm/setup` v2.1.0). Moving tags (`@v4`, `@v7`, `@latest`) are rejected fail-closed by `pnpm repo:check`.
3. **No Secrets in CI:** No PR job references repository secrets or environment variables.
4. **Credential Isolation:** Checkout specifies `persist-credentials: false` to ensure installation tokens are not retained on disk.
5. **No `pull_request_target`:** Standard `pull_request` event ensures untrusted fork code cannot access elevated permissions.
6. **No Self-Hosted Runners:** All jobs run on ephemeral GitHub-hosted infrastructure (`ubuntu-24.04`). Legacy Azure runner infrastructure remains inactive and powered off.

*Note on pnpm setup:* We adopt `pnpm/setup` v2.1.0 as the official successor for pnpm v11+ to avoid the bootstrap dependency vulnerability in `pnpm/action-setup` v6.0.9 (GHSA-qrv3-253h-g69c). `install: false` is configured so that `pnpm install --frozen-lockfile` remains the authoritative package installer. `actions/setup-node` v7 remains the Node runtime authority.
