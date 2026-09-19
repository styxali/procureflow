# PF-04 Finding Resolution Record

* **Review Type:** Staff-level CI/CD and software-supply-chain adversarial self-review
* **Date:** 2026-09-19
* **Project:** ProcureFlow PF-04 (Staged GitHub Actions CI and Local act Simulation)

---

## 1. Triage Table

| Finding ID | Title | Disposition | Target / Status | Verification |
|---|---|---|---|---|
| PF04-REV-001 | Hallucinated Action Commit SHA for `actions/setup-node` | ACCEPTED | Fixed in PF-04 | `pnpm act:pr` and `pnpm act:full` resolve `49933ea5288caeca8642d1e84afbd3f7d6820020` without git clone reference errors |
| PF04-REV-002 | Script Check Contract Failure in `verify.sh` on Root Script Reorganization | ACCEPTED | Fixed in PF-04 | `pnpm repo:check` and `pnpm check` pass with exit code 0 |
| PF04-REV-003 | Obsolete Pre-Governance Azure Workflows Violating Supply-Chain Rules | ACCEPTED | Fixed in PF-04 | Only `.github/workflows/ci.yml` exists; `scripts/repository/verify.sh` verifies zero self-hosted references |

---

## 2. Detailed Resolutions

### PF04-REV-001
* **Finding:** `actions/setup-node` had an invalid commit SHA that caused `act` to fail on `git clone`.
* **Disposition:** ACCEPTED
* **Resolution:** Replaced the invalid hash with the authentic, verified SHA `49933ea5288caeca8642d1e84afbd3f7d6820020` (`v4.4.0`) in both `quick` and `deep` jobs of `.github/workflows/ci.yml`.
* **Verification:** `pnpm act:pr` and `pnpm act:full` completed dry-run DAG execution successfully with exit code 0.

### PF04-REV-002
* **Finding:** `verify.sh` failed when `check` was updated to `pnpm run ci:full` because it expected the literal string `test:smoke:api`.
* **Disposition:** ACCEPTED
* **Resolution:** Updated `verify.sh` to enforce that `ci:deep` includes `test:smoke:api`, and `check` invokes `ci:full` or `test:smoke:api`. Added all `ci:*` and `act:*` scripts to the required list.
* **Verification:** `pnpm repo:check` passes with exit code 0.

### PF04-REV-003
* **Finding:** Pre-governance Azure workflows in `.github/workflows/` violated supply-chain immutability rules.
* **Disposition:** ACCEPTED
* **Resolution:** Removed `.github/workflows/azure-runner-smoke.yml` and `.github/workflows/self-hosted-direct-test.yml` from the working tree.
* **Verification:** Only `.github/workflows/ci.yml` remains in `.github/workflows/`, and `verify.sh` passes fail-closed supply-chain scans.
