Refs #11

## Outcome

Refresh GitHub Actions third-party action runtime dependencies to Node.js 24-compatible releases, migrate to `pnpm/setup` v2.1.0 to eliminate the bootstrap advisory GHSA-qrv3-253h-g69c, and pin the runner image to `ubuntu-24.04`, eliminating runtime deprecation warnings while strictly preserving PF-04 staged execution semantics, immutable supply-chain pinning, and explicit dependency installation authority.

---

## Changes

### 1. Hosted Workflow (`.github/workflows/ci.yml`)
- **Pinned Runner Image:** Changed `runs-on: ubuntu-latest` to `runs-on: ubuntu-24.04` across all jobs (`quick` and `deep`).
- **Upgraded Action Pins (Full 40-hex SHAs):**
  - `actions/checkout`: upgraded to `3d3c42e5aac5ba805825da76410c181273ba90b1` (`v7.0.1`)
  - `actions/setup-node`: upgraded to `820762786026740c76f36085b0efc47a31fe5020` (`v7.0.0`)
  - `pnpm/setup`: migrated from legacy `pnpm/action-setup` to `703c52620218391530e48b9e8870d5c0082e1b9b` (`v2.1.0`), configured with:
    ```yaml
    with:
      version: 11.15.1
      install: false
    ```
- **Preserved Installation Step:** Explicit `pnpm install --frozen-lockfile` remains the sole dependency installation authority.

### 2. Repository Verifier (`scripts/repository/verify.sh`)
- Updated **Invariant 3** to verify that `.github/workflows/ci.yml` strictly specifies `runs-on: ubuntu-24.04` and rejects mutable `ubuntu-latest` and `self-hosted`.
- Added **Invariant 9** requiring `pnpm/setup@703c52620218391530e48b9e8870d5c0082e1b9b` and forbidding any active reference to legacy `pnpm/action-setup`.
- Maintained all fail-closed checks for 40-hex SHA format, moving action tags, least privilege (`contents: read`), zero secrets, and non-persistent credentials.

### 3. Local `act` Simulation Wrapper (`scripts/ci/run-act.sh`)
- Configured `-P ubuntu-24.04=catthehacker/ubuntu:act-24.04` in `ACT_ARGS` so local event simulations correctly map the pinned runner image without warning.

### 4. Documentation
- Updated [ADR-0004](../../adr/0004-use-staged-github-actions-ci.md) Section 6 Maintenance History.
- Updated [CI Guide](../../guides/continuous-integration.md) and [README.md](../../../README.md) to record the `ubuntu-24.04` runner pin and `pnpm/setup` v2.1.0 decision.

---

## Preserved Invariants & Non-Goals

- **Preserved Event Matrix:**
  - Draft PR: Quick and Deep skipped (0 runner minutes).
  - Ready PR: Quick runs; Deep is skipped.
  - Push to `main`: Quick runs, followed by Deep upon pass.
  - Manual dispatch: `mode=quick` executes Quick; `mode=full` executes Quick then Deep.
- **Preserved Security Posture:** `contents: read`, `persist-credentials: false`, zero secrets in PR jobs, no `pull_request_target`, no self-hosted runners.
- **Non-Goals:** Zero application, database, package dependency, cloud infrastructure, or self-hosted runner modifications.

---

## Verification & Evidence

All evidence committed under `docs/evidence/ci-runtime-refresh/`:
- **Negative Action Pin Probe:** Moving tag injection (`pnpm/setup@v2`) rejected fail-closed with exit code 1 (`negative-action-pin-output.txt`).
- **Local Verification:** Full execution of `pnpm install --frozen-lockfile`, `pnpm ci:quick`, `pnpm ci:deep`, `pnpm ci:full`, `pnpm repo:check`, and `pnpm check` passed cleanly with exit code 0 (`local-verification-output.txt`).
- **Local `act` Simulation:** `pnpm act:list`, `pnpm act:draft`, `pnpm act:pr`, `pnpm act:quick`, and `pnpm act:full` all passed cleanly (`act-proof-summary.md`).
- **Risk and Failure-Mode Review:** 12 invariant checks verified clean; RR-001 and RR-002 findings resolved (`review-findings.md`, `finding-resolution.md`).

---

## Remote Proof (Pending Hosted Gate)

Hosted verification is planned per `docs/evidence/ci-runtime-refresh/remote-proof-plan.md` upon branch push:
- [ ] Confirm Draft PR #12 allocates 0 runner compute.
- [ ] Confirm Ready PR #12 executes Quick on `ubuntu-24.04` and skips Deep.
- [ ] Confirm `main` push executes Quick then Deep on `ubuntu-24.04`.
- [ ] Confirm Node.js 20 action-runtime warnings are absent from hosted execution logs.
- [ ] Confirm GHSA-qrv3-253h-g69c audit finding is absent from pnpm setup step.
