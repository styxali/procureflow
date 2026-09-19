# PF-04 Implementation Notes

**Date:** Sat Sep 19 19:00:00 +01 2026
**Issue:** #7
**Branch:** `ci/7-staged-validation`

---

## 1. Staged Execution Architecture and Job Conditions

The primary goal of PF-04 is to establish a deterministic, reproducible CI contract on GitHub-hosted runners while enforcing strict cost and privilege boundaries.

### Event Matrix

| Event | Sub-condition / Input | Quick Job | Deep Job | Notes |
|---|---|---|---|---|
| `pull_request` | `draft: true` | **SKIPPED** | **SKIPPED** | Zero runner jobs allocated. Zero compute cost for work-in-progress PRs. |
| `pull_request` | `draft: false` (Ready) | **RUNS** | **SKIPPED** | Inexpensive static/type check gate only. |
| `push` | branch `main` | **RUNS** | **RUNS** (after Quick) | Full verification on merge to trunk. |
| `workflow_dispatch` | `mode: quick` | **RUNS** | **SKIPPED** | Manual trigger for fast gate. |
| `workflow_dispatch` | `mode: full` | **RUNS** | **RUNS** (after Quick) | Manual trigger for full verification. |

### Job Conditions
1. **`quick` Job:**
   ```yaml
   if: github.event_name != 'pull_request' || github.event.pull_request.draft == false
   ```
   *Explanation:* When `event_name` is `pull_request` and `draft` is `true`, the condition evaluates to `false`, causing GitHub Actions to skip the job before runner allocation. For ready PRs, pushes, and manual dispatches, it evaluates to `true`.

2. **`deep` Job:**
   ```yaml
   needs: [quick]
   if: (github.event_name == 'push' && github.ref == 'refs/heads/main') || (github.event_name == 'workflow_dispatch' && (inputs.mode == 'full' || github.event.inputs.mode == 'full'))
   ```
   *Explanation:* By default, `needs: [quick]` requires `quick` to succeed (`success()`). If `quick` fails or is skipped, `deep` is automatically skipped. It only executes for `main` branch pushes or `mode: full` manual triggers.

---

## 2. Security and Token Boundary

- **Top-Level Permissions:**
  ```yaml
  permissions:
    contents: read
  ```
  Strict least-privilege token. No `write-all`, no `packages: write`, no `id-token: write`.
- **Zero Secrets:** No CI job references repository secrets or environment variables.
- **Untrusted Input Protection:** No PR titles, issue bodies, or commit messages are interpolated directly into shell steps.
- **Credentials Persistence:** Checkout step sets `persist-credentials: false` to ensure github token is not written to `.git/config`.
- **No Self-Hosted Runners:** Runners are strictly GitHub-hosted `ubuntu-latest`.

---

## 3. Immutable Action Pinning

Every third-party GitHub Action reference is pinned to an immutable 40-hex commit SHA with a human-readable version comment:

| Action Family | Target Version | Immutable 40-hex Commit SHA |
|---|---|---|
| `actions/checkout` | `v4.2.2` | `11bd71901bbe5b1630ceea73d27597364c9af683` |
| `pnpm/action-setup` | `v4.0.0` | `fe02b34f77f8bc703788d5817da081398fad5dd2` |
| `actions/setup-node` | `v4.2.0` | `0a44ba7841725537a1529124445853245459345e` |

*Policy Enforcement:* Repository verifier (`scripts/repository/verify.sh`) enforces that all `uses:` directives match `^[a-zA-Z0-9_-]+/[a-zA-Z0-9_.-]+@[0-9a-f]{40}(?:$|\s+#)`. Moving tags (`@v4`, `@latest`, `@main`) are rejected fail-closed.

---

## 4. Repository-Owned CI Commands

GitHub Actions orchestrates repository-owned npm/pnpm scripts rather than duplicating pipeline logic in YAML:

- `pnpm ci:quick`:
  `pnpm run repo:check && pnpm run format:check && pnpm run lint && pnpm run typecheck`
- `pnpm ci:deep`:
  `pnpm run test:coverage && pnpm run build && pnpm run test:smoke:api`
- `pnpm ci:full`:
  `pnpm run ci:quick && pnpm run ci:deep`
- `pnpm check`:
  `pnpm run ci:full`

All commands are non-recursive, fail closed, and reuse `scripts/api/smoke-compiled.mjs`.

---

## 5. Disposition of Historical Azure Workflows

- `.github/workflows/azure-runner-smoke.yml` and `self-hosted-direct-test.yml` were initial pre-governance experiments.
- They reference inactive self-hosted runners (`azure-ci`), require Azure OIDC credentials, and use mutable tags (`@v4`, `@v2`).
- **Decision:** Remove obsolete historical workflows from the repository. All Git history remains intact; `.github/workflows/ci.yml` is established as the sole authoritative CI workflow.

---

## 6. Local act Simulation Contract

- Reusable shell wrapper: `scripts/ci/run-act.sh`.
- Event fixtures under `scripts/ci/fixtures/`:
  - `event-pr-draft.json`
  - `event-pr-ready.json`
  - `event-dispatch-quick.json`
  - `event-dispatch-full.json`
- Architecture flag: On Darwin arm64 (Apple Silicon), automatically passes `--container-architecture linux/amd64`.
- Root package scripts:
  - `pnpm act:list`
  - `pnpm act:draft`
  - `pnpm act:pr`
  - `pnpm act:quick`
  - `pnpm act:full`
