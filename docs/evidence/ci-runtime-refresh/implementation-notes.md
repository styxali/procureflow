# Implementation Notes — CI Runtime Refresh

## 1. Context and Motivation

During post-merge execution of PF-04, GitHub Actions issued deprecation warnings regarding GitHub Actions runtimes:
- Pinned action dependencies (`actions/checkout@v4`, `actions/setup-node@v4`, `pnpm/action-setup@v4`) targeted the deprecated Node.js 20 GitHub Action runner runtime.
- The hosted workflow targeted the mutable `ubuntu-latest` label, creating potential for unexpected runner environment shifts.

Additionally, independent upstream review identified that `pnpm/action-setup` v6.0.9 embeds pnpm 11.7.0 in its bootstrap path, triggering High-severity advisory GHSA-qrv3-253h-g69c before switching to the requested pnpm version. `pnpm/setup` is the official successor for pnpm v11+.

This maintenance slice updates action dependencies to Node.js 24-compatible releases, adopts `pnpm/setup` v2.1.0 to eliminate the bootstrap advisory, and pins the runner image to `ubuntu-24.04` while preserving all PF-04 execution semantics and supply-chain security invariants.

---

## 2. Changes Applied

### A. Authoritative Workflow (`.github/workflows/ci.yml`)

1. **Pinned Runner Image:**
   - Changed `runs-on: ubuntu-latest` to `runs-on: ubuntu-24.04` in both `quick` and `deep` jobs.
2. **Upgraded Action Pins (Immutable 40-hex SHAs):**
   - `actions/checkout`:
     - Old: `11bd71901bbe5b1630ceea73d27597364c9af683` (# v4.2.2)
     - New: `3d3c42e5aac5ba805825da76410c181273ba90b1` (# v7.0.1)
   - `actions/setup-node`:
     - Old: `49933ea5288caeca8642d1e84afbd3f7d6820020` (# v4.4.0)
     - New: `820762786026740c76f36085b0efc47a31fe5020` (# v7.0.0)
   - `pnpm/setup` (successor to `pnpm/action-setup`):
     - Action: `703c52620218391530e48b9e8870d5c0082e1b9b` (# v2.1.0)
     - Configuration:
       ```yaml
       with:
         version: 11.15.1
         install: false
       ```
     - Auto-installation disabled (`install: false`) so the repository's explicit `pnpm install --frozen-lockfile` remains the authoritative installation step.
     - `actions/setup-node` v7 remains the Node runtime authority; `pnpm/setup` does not install Node.

### B. Repository Governance Verifier (`scripts/repository/verify.sh`)

- Extended **Invariant 3** to verify that `.github/workflows/ci.yml` strictly specifies `runs-on: ubuntu-24.04` and explicitly rejects mutable `ubuntu-latest` and `self-hosted`.
- Added **Invariant 9** requiring `pnpm/setup@703c52620218391530e48b9e8870d5c0082e1b9b` and strictly forbidding any active reference to legacy `pnpm/action-setup`.
- All fail-closed checks for 40-hex SHA format, moving action tags, least-privilege permissions (`contents: read`), secret absence, and non-persistent credentials remain strictly enforced.

### C. Local CI Simulation Wrapper (`scripts/ci/run-act.sh`)

- Added `-P ubuntu-24.04=catthehacker/ubuntu:act-24.04` to `ACT_ARGS` so `act` correctly maps the pinned `ubuntu-24.04` runner label to the container environment rather than skipping the platform.

### D. Architectural Decision Records & Guides

- Updated [ADR-0004](../../adr/0004-use-staged-github-actions-ci.md) with **Section 6: Maintenance History** documenting the motivation, SHA upgrades, and adoption of `pnpm/setup` v2.1.0 for Issue #11.
- Updated [Continuous Integration Guide](../../guides/continuous-integration.md) to reflect `ubuntu-24.04`, current action versions, and recorded the decision to use `pnpm/setup` v2.1.0 with `install: false`.
- Updated [README.md](../../../README.md) to align runner labels and action SHA prefixes (`pnpm/setup@703c5262...`).

---

## 3. Preserved Invariants and Non-Goals

- **Preserved Semantics:** Draft PR skipping, Ready PR Quick validation, `main` push Quick+Deep validation, manual dispatch modes.
- **Security Invariants:** `contents: read`, `persist-credentials: false`, zero secrets in PR workflows, no `pull_request_target`, no self-hosted runners.
- **Explicit Installation Authority:** Dependency installation is performed strictly by explicit `pnpm install --frozen-lockfile`.
- **Node Runtime Authority:** Node 24 runtime contract is strictly managed by `actions/setup-node` v7 reading `.nvmrc`.
- **Zero Scope Creep:** Zero application code, package dependencies, or database configurations were modified.
