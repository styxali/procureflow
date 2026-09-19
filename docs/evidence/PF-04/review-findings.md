# PF-04 Adversarial Self-Review Findings

* **Review Type:** Staff-level CI/CD and software-supply-chain adversarial self-review
* **Scope:** ProcureFlow PF-04 (Staged GitHub Actions CI and Local act Simulation)
* **Date:** 2026-09-19
* **Reviewer:** Antigravity (Pair Programming Assistant)

---

## 1. 25-Point Falsification Checklist

| # | Falsification Check | Status | Finding / Evidence |
|---|---|---|---|
| 1 | Draft PRs allocate zero Quick/Deep hosted runner jobs | FALSIFIED (Clean) | `if: github.event_name != 'pull_request' \|\| github.event.pull_request.draft == false` evaluates to `false` at the job level. Proved via `pnpm act:draft` (zero jobs run). |
| 2 | Ready PR runs Quick only | FALSIFIED (Clean) | `quick` evaluates to `true`; `deep` evaluates to `false`. Proved via `pnpm act:pr` (`Quick Validation` succeeds, `Deep Validation` skipped). |
| 3 | main runs Quick then Deep | FALSIFIED (Clean) | On push to `main`, `quick` executes, followed by `deep` via `needs: [quick]`. |
| 4 | manual quick runs Quick only | FALSIFIED (Clean) | Proved via `pnpm act:quick` (`Quick Validation` succeeds, `Deep Validation` skipped). |
| 5 | manual full runs Quick then Deep | FALSIFIED (Clean) | Proved via `pnpm act:full` (`Quick Validation` succeeds, then `Deep Validation` succeeds). |
| 6 | Deep can run after Quick failure | FALSIFIED (Clean) | `deep` specifies `needs: [quick]` without `always()`, which defaults to requiring `success('quick')`. |
| 7 | Stale runs fail to cancel | FALSIFIED (Clean) | Concurrency configured with `cancel-in-progress: true` keyed by workflow and PR number/ref. |
| 8 | External action refs are mutable | FALSIFIED (Clean) | All actions pinned to full 40-hex commit hashes. `verify.sh` rejects non-40-hex refs. |
| 9 | Action SHA checks accept malformed pins | FALSIFIED (Clean) | Negative probe proved that moving tag `@v4` caused `verify.sh` to fail closed. |
| 10 | pnpm version drifts from repository policy | FALSIFIED (Clean) | `pnpm/action-setup` reads version from `packageManager` in `package.json` (`pnpm@11.15.1`). |
| 11 | Node version drifts from `.nvmrc` | FALSIFIED (Clean) | `actions/setup-node` configured with `node-version-file: '.nvmrc'` (`24.18.0`). |
| 12 | Install is not frozen | FALSIFIED (Clean) | Steps explicitly run `pnpm install --frozen-lockfile`. |
| 13 | Cache becomes correctness-critical | FALSIFIED (Clean) | `cache: 'pnpm'` in `actions/setup-node` accelerates downloads; a cache miss falls back to registry fetch without failing. |
| 14 | Token has write permission | FALSIFIED (Clean) | Top-level `permissions: contents: read`. Zero write scopes granted. |
| 15 | Checkout persists credentials | FALSIFIED (Clean) | Checkout steps explicitly configure `persist-credentials: false`. |
| 16 | `pull_request_target` exists | FALSIFIED (Clean) | Authoritative workflow uses standard `pull_request`. Verifier enforces absence of `pull_request_target`. |
| 17 | PR jobs reference secrets | FALSIFIED (Clean) | `ci.yml` contains zero references to `secrets.`. |
| 18 | Untrusted PR metadata reaches shell unsafely | FALSIFIED (Clean) | No `${{ github.event.pull_request.title }}` or body variables are interpolated into `run:` scripts. |
| 19 | Self-hosted runner is exposed to `pull_request` | FALSIFIED (Clean) | All jobs use GitHub-hosted `ubuntu-latest`. Historical Azure workflows removed. |
| 20 | CI duplicates PF-03 smoke instead of invoking it | FALSIFIED (Clean) | Reuses `scripts/api/smoke-compiled.mjs` via `pnpm ci:deep`. |
| 21 | act fixtures misrepresent Draft/Ready state | FALSIFIED (Clean) | Fixtures accurately supply `pull_request.draft: true` and `draft: false`. |
| 22 | macOS/Apple-Silicon act handling damages portable behavior | FALSIFIED (Clean) | `scripts/ci/run-act.sh` conditionally adds `--container-architecture linux/amd64` only on Darwin arm64. |
| 23 | Historical Azure workflows appear authoritative accidentally | FALSIFIED (Clean) | Obsolete pre-governance workflows removed from repository tree. |
| 24 | Documentation claims remote proof that has not happened | FALSIFIED (Clean) | Evidence clearly delineates local proof vs. pending remote proof in `remote-proof-plan.md`. |
| 25 | Database/broker/telemetry/deployment scope leaked into PF-04 | FALSIFIED (Clean) | Zero database, broker, telemetry, deployment, or AI dependencies added. |

---

## 2. Findings Summary

| ID | Title | Severity | Disposition |
|---|---|---|---|
| PF04-REV-001 | Hallucinated Action Commit SHA for `actions/setup-node` | HIGH | ACCEPTED — Resolved in PF-04 |
| PF04-REV-002 | Script Check Contract Failure in `verify.sh` on Root Script Reorganization | MEDIUM | ACCEPTED — Resolved in PF-04 |
| PF04-REV-003 | Obsolete Pre-Governance Azure Workflows Violating Supply-Chain Rules | LOW | ACCEPTED — Resolved in PF-04 |

---

## 3. Detailed Findings

### PF04-REV-001: Hallucinated Action Commit SHA for `actions/setup-node`

* **Severity:** HIGH
* **Exact Evidence:**
  Initial configuration utilized an unverified commit SHA `0a44ba7841725537a1529124445853245459345e` for `actions/setup-node`. During `act` execution, Git failed to locate the commit:
  ```text
  *DRYRUN* [CI/Quick Validation]   ☁  git clone 'https://github.com/actions/setup-node' # ref=0a44ba7841725537a1529124445853245459345e
  *DRYRUN* [CI/Quick Validation] Unable to resolve 0a44ba7841725537a1529124445853245459345e: reference not found
  Error: reference not found
  ```
* **Failure Scenario:**
  Any CI execution on GitHub or `act` would immediately crash on the setup-node step due to an invalid git object reference.
* **Smallest Correction:**
  Replaced with the verified, authentic 40-hex commit hash `49933ea5288caeca8642d1e84afbd3f7d6820020` (`v4.4.0`), verified to exist and resolve in `act`.
* **Disposition:** ACCEPTED — Resolved in PF-04.

---

### PF04-REV-002: Script Check Contract Failure in `verify.sh` on Root Script Reorganization

* **Severity:** MEDIUM
* **Exact Evidence:**
  When adding `ci:quick`, `ci:deep`, and `ci:full` to `package.json` and changing root `check` to `pnpm run ci:full`, `scripts/repository/verify.sh` failed with:
  ```text
  [FAIL] Root check script must include test:smoke:api
  ```
* **Failure Scenario:**
  `pnpm check` and `pnpm repo:check` fail fail-closed because `verify.sh` expected literal `"test:smoke:api"` inside `scripts["check"]`.
* **Smallest Correction:**
  Updated `verify.sh` to enforce that `ci:deep` contains `test:smoke:api`, and `check` contains `ci:full` (or `test:smoke:api`), and added all `ci:*` and `act:*` commands to `required_scripts`.
* **Disposition:** ACCEPTED — Resolved in PF-04.

---

### PF04-REV-003: Obsolete Pre-Governance Azure Workflows Violating Supply-Chain Rules

* **Severity:** LOW
* **Exact Evidence:**
  Historical workflows `.github/workflows/azure-runner-smoke.yml` and `self-hosted-direct-test.yml` referenced moving tags (`@v4`, `@v2`), self-hosted runner labels (`azure-ci`), and Azure OIDC secrets.
* **Failure Scenario:**
  Supply-chain verification would either fail or require complex exemptions for dead, unexecuted workflows.
* **Smallest Correction:**
  Removed obsolete historical workflows from the working tree, establishing `.github/workflows/ci.yml` as the sole authoritative workflow.
* **Disposition:** ACCEPTED — Resolved in PF-04.
