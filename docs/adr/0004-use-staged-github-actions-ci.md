# ADR-0004: Use Staged GitHub Actions CI and Local act Simulation

* **Status:** Accepted
* **Date:** 2026-09-19
* **Deciders:** Ali (@styxali), Antigravity (Pair Programming Assistant)

---

## 1. Context and Problem Statement

ProcureFlow established repository governance (PF-01), a TypeScript/Jest quality baseline (PF-02), and an initial NestJS Express API with compiled TCP smoke validation (PF-03). However, repository validation was executed strictly on local developer workstations and not independently reproduced on GitHub-hosted infrastructure.

Additionally, unconstrained CI workflows risk excessive compute consumption, secret leakage, supply-chain vulnerabilities via mutable action tags, and prolonged feedback loops. We need a deterministic, cost-aware, least-privilege CI architecture that independently reproduces local gates on GitHub-hosted runners while providing local simulation via `act`.

---

## 2. Decision Drivers

1. **Deterministic Reproducibility:** Ensure repository-owned validation commands (`pnpm ci:quick`, `pnpm ci:deep`, `pnpm ci:full`) execute identically on developer workstations and hosted runners.
2. **Cost and Resource Control:** Prevent wasteful runner allocation for work-in-progress Draft PRs, cancel obsolete in-flight runs, and decouple fast PR feedback (Quick) from deep test/smoke proof (Deep).
3. **Supply-Chain Security:** Pin all third-party GitHub Actions to immutable 40-hex commit SHAs to protect against tag mutation and malicious upstream updates.
4. **Least Privilege:** Enforce `contents: read` token permissions, eliminate secret access from PR jobs, disable persisted git credentials during checkout, and avoid `pull_request_target`.
5. **No Self-Hosted Runner Exposure:** Untrusted pull request code must never run on self-hosted infrastructure.
6. **Local Feedback Loop:** Enable developers to simulate GitHub Actions workflows and event conditions locally using `act` before marking PRs ready.

---

## 3. Decision

We adopt a single authoritative staged GitHub Actions workflow (`.github/workflows/ci.yml`) powered by repository-owned commands, complemented by local simulation via `act`.

### A. Execution Model

- **Draft Pull Request:** Quick and Deep jobs are skipped at the job level before runner allocation. Zero runner minutes allocated.
- **Ready Pull Request (Ready for Review):** Executes **Quick** validation only (repository verification, formatting, linting, typechecking). Deep is skipped.
- **Merge to `main` (Push):** Executes **Quick**, followed by **Deep** validation (coverage, build, compiled API smoke) only upon successful Quick completion.
- **Manual Dispatch (`mode=quick`):** Executes **Quick** validation only.
- **Manual Dispatch (`mode=full`):** Executes **Quick**, followed by **Deep** validation.

```
+--------------------------------------------------------------------+
|                         GitHub Actions Event                       |
+--------------------------------------------------------------------+
       |                                       |
  [Draft PR]                             [Ready PR / main / dispatch]
       |                                       |
       v                                       v
  (All jobs skipped)                   +---------------+
  (No runners allocated)               |     Quick     |
                                       +---------------+
                                               |
                          +--------------------+--------------------+
                          | (Ready PR / quick) | (main push / full) |
                          v                    v
                      (Skipped)          +---------------+
                                         |     Deep      |
                                         +---------------+
```

### B. Security Architecture

1. **Token Boundary:** Default top-level `permissions: contents: read`. No elevated scopes (`write-all`, `id-token: write`, `packages: write`).
2. **Action Pinning:** All external actions (`actions/checkout`, `pnpm/setup`, `actions/setup-node`) are pinned to immutable 40-character commit hashes. Moving tags (`@v4`, `@main`, `@latest`) are forbidden and rejected fail-closed by static repository verification.
3. **Zero Secrets in PRs:** No job references repository secrets, environment secrets, or OIDC tokens.
4. **Credential Isolation:** Checkout specifies `persist-credentials: false` to ensure the installation token is not stored in `.git/config`.
5. **Event Isolation:** Only standard `pull_request` is used; `pull_request_target` is strictly forbidden.
6. **Runner Isolation:** All jobs run on ephemeral GitHub-hosted runners, pinned to `ubuntu-24.04` (initially `ubuntu-latest` during PF-04) for environment reproducibility. Self-hosted runners are not used for CI.

### C. Cost and Concurrency Control

- Workflow concurrency cancels obsolete runs on new commits:
  ```yaml
  concurrency:
    group: ci-${{ github.workflow }}-${{ github.event.pull_request.number || github.ref }}
    cancel-in-progress: true
  ```
- Draft PR pushes do not provision runner containers.
- Deep test coverage, production build, and compiled TCP smoke tests execute only after merge to `main` or upon explicit manual request.

### D. Local `act` Simulation Contract

- `scripts/ci/run-act.sh` orchestrates local workflow execution with event fixtures:
  - `pnpm act:list`: inspect workflow DAG.
  - `pnpm act:draft`: simulate draft PR skipping.
  - `pnpm act:pr`: simulate ready PR quick execution.
  - `pnpm act:quick`: simulate manual quick execution.
  - `pnpm act:full`: simulate manual full execution.
- `act` serves as fast developer feedback; it does not replace official GitHub-hosted remote execution.

---

## 4. Alternatives Considered

1. **Full CI on Every Draft Push:**
   - *Rejected:* Wastes hosted runner minutes and slows developer iterations on early drafts.
2. **No Remote CI (Local-Only Gates):**
   - *Rejected:* Leaves trunk susceptible to environment drift between developer machines and clean production environments.
3. **Separate Workflows for Every Layer (Quick vs. Deep):**
   - *Rejected:* Increases configuration sprawl, duplicates setup steps, and complicates concurrency management across multiple workflow files.
4. **Self-Hosted Azure Runner for All PR Jobs:**
   - *Rejected:* Exposes private cloud compute and networks to arbitrary pull request code execution without sandboxing.
5. **Only Running CI on `main` After Merge:**
   - *Rejected:* Defeats pre-merge quality gates, leading to broken trunk and high remediation latency.

---

## 5. Consequences

### Positive
- Zero runner minutes consumed for draft PR iterations.
- Complete supply-chain immutability via 40-hex action pins.
- Clean separation between cheap static validation (Quick) and expensive runtime verification (Deep).
- Zero secret exposure risk.
- Local `act` workflow verification available before pushing.

### Negative / Trade-offs
- Updating GitHub Actions dependencies requires updating commit SHAs and comments rather than relying on automated tag updates.
- Developers must explicitly mark PRs ready for review or manually dispatch full validation when end-to-end remote testing is needed prior to merge.
- `act` requires local Docker daemon and may behave slightly differently from GitHub-hosted virtual environments.

---

## 6. Maintenance History

### Maintenance Slice: Issue #11 (Action Runtime & Runner Refresh)
- **Runner Pinned:** Pinned runner image from mutable `ubuntu-latest` to reproducible `ubuntu-24.04` to avoid unexpected host environment shifts.
- **Node.js 24 Runtimes:** Upgraded third-party action pins to Node.js 24-compatible releases to eliminate Node.js 20 action-runtime deprecation warnings:
  - `actions/checkout`: `3d3c42e5aac5ba805825da76410c181273ba90b1` (`v7.0.1`)
  - `actions/setup-node`: `820762786026740c76f36085b0efc47a31fe5020` (`v7.0.0`)
  - `pnpm/setup`: `703c52620218391530e48b9e8870d5c0082e1b9b` (`v2.1.0`)
- **pnpm Setup Migration:** Replaced `pnpm/action-setup` with `pnpm/setup` v2.1.0 (the successor action for pnpm v11+) to eliminate upstream supply-chain audit finding GHSA-qrv3-253h-g69c present in `pnpm/action-setup` v6.0.9 bootstrap path. Auto-install is disabled (`install: false`) so the repository's explicit `pnpm install --frozen-lockfile` remains the authoritative installation step. `actions/setup-node` v7 remains the Node runtime authority.
