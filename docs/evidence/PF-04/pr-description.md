## Problem / Context

ProcureFlow previously established repository governance (PF-01), a TypeScript/Jest quality baseline (PF-02), and a NestJS Express API baseline with compiled TCP process smoke proof (PF-03), but all validation was executed strictly on local workstations without independent reproduction on hosted CI infrastructure.

Refs #7

## Outcome

Establishes a cost-aware, least-privilege staged GitHub Actions CI workflow (`.github/workflows/ci.yml`) powered by repository-owned validation commands (`pnpm ci:quick`, `pnpm ci:deep`, `pnpm ci:full`), pins all external actions to immutable 40-hex commit hashes, eliminates runner job allocations on Draft PRs, provides local workflow simulation via `act`, and extends the repository verifier with fail-closed supply-chain checks.

## Scope

### Included
- Authoritative staged workflow: `.github/workflows/ci.yml` targeting GitHub-hosted `ubuntu-latest`.
- Repository CI commands:
  - `pnpm ci:quick`: offline verifier, Prettier formatting, ESLint flat config, TypeScript typechecking.
  - `pnpm ci:deep`: Jest test coverage with V8 thresholds, production build, compiled TCP process smoke.
  - `pnpm ci:full`: sequential composition of `ci:quick` followed by `ci:deep`.
- Staged event scheduling:
  - Draft PR: zero runner jobs allocated (Quick & Deep skipped at job level).
  - Ready PR: Quick runs; Deep skipped.
  - Push to `main`: Quick runs, followed by Deep upon Quick success.
  - Manual dispatch (`mode=quick`): Quick runs; Deep skipped.
  - Manual dispatch (`mode=full`): Quick runs, followed by Deep upon Quick success.
- Concurrency cancellation: `ci-${{ github.workflow }}-${{ github.event.pull_request.number || github.ref }}` with `cancel-in-progress: true`.
- Security & least-privilege token boundaries: `permissions: contents: read`, zero secrets, `persist-credentials: false`, no `pull_request_target`, no self-hosted runners.
- Immutable action pins:
  - `actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683` (# v4.2.2)
  - `pnpm/action-setup@fe02b34f77f8bc703788d5817da081398fad5dd2` (# v4.0.0)
  - `actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020` (# v4.4.0)
- Local `act` simulation contract: `scripts/ci/run-act.sh` and root scripts `pnpm act:list`, `pnpm act:draft`, `pnpm act:pr`, `pnpm act:quick`, `pnpm act:full` with event fixtures.
- Controlled negative supply-chain probe proving verifier rejects moving tags (`@v4`).
- Removal of obsolete pre-governance bootstrap workflows (`azure-runner-smoke.yml`, `self-hosted-direct-test.yml`).
- ADR-0004 (`docs/adr/0004-use-staged-github-actions-ci.md`) and CI Guide (`docs/guides/continuous-integration.md`).
- Extended repository verifier (`scripts/repository/verify.sh`).

### Explicitly Excluded (Non-Goals)
- No database or ORM layer (PostgreSQL, Prisma, Testcontainers).
- No message brokers or background job queues (RabbitMQ, Redis, BullMQ).
- No authentication, authorization, OIDC, or multi-tenancy.
- No telemetry, OpenTelemetry, Prometheus metrics, or structured logging.
- No container image publishing (Docker build/push to registry).
- No Azure deployment or infrastructure-as-code.
- No self-hosted runner infrastructure jobs.
- No CodeQL, dependency review, or load testing.

## Authority and Invariants

- **Repository Script Authority**: Repository scripts own validation semantics; GitHub Actions orchestrates repository commands without reimplementing pipeline logic in YAML.
- **Supply-Chain Immutability**: All third-party action references must use full 40-hex commit hashes. Moving tags (`@v4`, `@main`) are strictly rejected.
- **Token Least Privilege**: Top-level permissions are strictly `contents: read`. No job may request write permissions or access secrets.
- **Zero Draft Compute**: Draft pull requests must never allocate runner jobs.
- **Simulation vs. Authority**: `act` is local developer feedback only; official GitHub-hosted runner execution is the authoritative remote proof.
- **Git Authority**: The maintainer (@styxali) exclusively executes Git/GitHub operations; automated scripts execute zero Git commands.

## Architecture and Design

- **Staged CI Pipeline**: Separates cheap deterministic static gates (Quick) from heavier runtime and compiled process verification (Deep).
- **Fail-Closed Progression**: Deep requires Quick to succeed via `needs: [quick]`. If Quick fails or is skipped, Deep is never executed.
- **Deterministic Toolchain**: Node.js version is sourced from `.nvmrc` (`24.18.0`); pnpm version is managed via `packageManager` in `package.json` (`11.15.1`). Installation uses `--frozen-lockfile`.

## Contracts

- **HTTP**: N/A (Reuses existing PF-03 liveness endpoint).
- **Database**: N/A
- **Events / Messages**: N/A
- **Schemas / Versions**: Monorepo package manifests conform to pnpm workspace protocol with exact pinning.
- **Configuration**:
  - `pnpm ci:quick`: `pnpm run repo:check && pnpm run format:check && pnpm run lint && pnpm run typecheck`
  - `pnpm ci:deep`: `pnpm run test:coverage && pnpm run build && pnpm run test:smoke:api`
  - `pnpm ci:full`: `pnpm run ci:quick && pnpm run ci:deep`
  - `pnpm check`: `pnpm run ci:full`

## Failure Modes

- **Action Supply-Chain Drift**: If a moving tag or malformed SHA is committed, `scripts/repository/verify.sh` fails closed before code can be merged.
- **In-Flight Run Invalidation**: Pushing a new commit to a PR immediately cancels any in-progress run for that PR via concurrency group cancellation.
- **Dependency Drift**: If `pnpm-lock.yaml` is out of sync with `package.json`, `pnpm install --frozen-lockfile` immediately fails the CI run.

## Security and Tenant Isolation

- **Zero Secrets**: No secret credentials or environment tokens are referenced in `.github/workflows/ci.yml`.
- **Checkout Credential Isolation**: `persist-credentials: false` prevents token retention in `.git/config`.
- **Untrusted PR Protection**: Standard `pull_request` event isolates PR code from repository write permissions. `pull_request_target` is strictly absent.
- **No Self-Hosted Runner Exposure**: All CI jobs run on ephemeral GitHub-hosted runners; no PR code can touch self-hosted machines.

## Observability

- **Logs**: Default GitHub Actions step logging.
- **Metrics**: N/A
- **Traces & Correlation IDs**: N/A

## Test and Verification Evidence

### Local CI Commands Execution
Executed sequentially and cleanly via `pnpm ci:full`:
1. `pnpm ci:quick` (exit 0): repo check, formatting, ESLint, typecheck.
2. `pnpm ci:deep` (exit 0): Jest coverage (100% on primitives, 9 passing), production build, compiled TCP smoke test with `SIGTERM` and bootstrap failure drills.
3. `pnpm ci:full` (exit 0): full sequential execution.

### Local `act` Simulation Evidence
Executed across all five routes via `scripts/ci/run-act.sh`:
- `pnpm act:list`: Parsed jobs `quick` and `deep` across declared triggers. Captured in `docs/evidence/PF-04/act-list-output.txt`.
- `pnpm act:draft`: Simulated draft PR event. Quick and Deep jobs skipped; 0 runners allocated. Captured in `docs/evidence/PF-04/act-draft-output.txt`.
- `pnpm act:pr`: Simulated ready PR event. Quick validation succeeded; Deep validation skipped. Captured in `docs/evidence/PF-04/act-ready-output.txt`.
- `pnpm act:quick`: Simulated manual dispatch (mode=quick). Quick validation succeeded; Deep validation skipped. Captured in `docs/evidence/PF-04/act-manual-quick-output.txt`.
- `pnpm act:full`: Simulated manual dispatch (mode=full). Quick validation succeeded, followed by Deep validation. Captured in `docs/evidence/PF-04/act-manual-full-output.txt`.

### Controlled Negative Action-Pin Probe
- Temporarily replaced `actions/checkout` SHA with `@v4`.
- Executed `bash scripts/repository/verify.sh`.
- Result: **FAIL** closed with `[FAIL] .github/workflows/ci.yml action 'actions/checkout' is not pinned to an immutable 40-hex commit SHA, found: 'v4'`. Output captured in `docs/evidence/PF-04/negative-action-pin-output.txt`.
- Restored authentic SHA (`11bd71901bbe5b1630ceea73d27597364c9af683`); verifier returned exit code 0.

### Historical Azure Workflow Disposition
- Pre-governance bootstrap workflows (`azure-runner-smoke.yml`, `self-hosted-direct-test.yml`) removed from working tree to ensure `.github/workflows/ci.yml` is the sole authoritative workflow.

## Engineering Review and Verification Record

- **Planning**: Defined in `docs/workflows/PF-04-staged-github-actions-ci.md` and `docs/evidence/PF-04/implementation-notes.md`.
- **Maintainer Authority**: Maintainer created issue #7, branch `ci/7-staged-validation`, and draft PR #8. Zero unauthorized Git/GitHub commands were executed.
- **Risk and Failure-Mode Review**: 25-point review checklist recorded in `docs/evidence/PF-04/review-findings.md`.
- **Finding Triage & Resolution**: 3 findings (PF04-REV-001 through PF04-REV-003) triaged as ACCEPTED and fully resolved in `docs/evidence/PF-04/finding-resolution.md`.

## Review Findings and Resolution

- **PF04-REV-001 (HIGH)**: Hallucinated action commit SHA for `actions/setup-node` failed git clone in `act`. -> ACCEPTED, exact-pinned verified SHA `49933ea5288caeca8642d1e84afbd3f7d6820020`.
- **PF04-REV-002 (MEDIUM)**: `verify.sh` failed when `check` invoked `ci:full` due to missing literal `test:smoke:api`. -> ACCEPTED, updated script assertions to validate `ci:deep` and `ci:full`.
- **PF04-REV-003 (LOW)**: Historical Azure workflows contained mutable tags and self-hosted runner selectors. -> ACCEPTED, removed obsolete files from repository.

## Limitations and Deferred Work

- **Remote Proof is Pending**: GitHub Actions hosted execution has NOT occurred yet. All evidence in this PR reflects local execution and `act` simulation. Hosted CI verification will run upon push as outlined in `docs/evidence/PF-04/remote-proof-plan.md`.
- **Private Repository Rulesets**: GitHub rulesets remain `POLICY-ONLY` due to account tier restrictions.

## Reviewer Focus

1. Verify that `.github/workflows/ci.yml` permissions are strictly `contents: read` with zero secret references.
2. Verify that all external actions use 40-hex commit hashes with version comments.
3. Verify that `pnpm act:draft` skips all runner jobs.
4. Verify that `pnpm ci:quick`, `ci:deep`, and `ci:full` match the repository command contract.

## Post-Merge Remote Verification Plan

1. Verify Draft PR allocates zero runner jobs on initial push.
2. Mark PR #8 ready and verify Quick validation passes remotely on hosted `ubuntu-latest`.
3. Squash-merge to `main` and verify Quick and Deep pass on push to `main`.
4. Trigger manual `workflow_dispatch` with `mode=quick` and `mode=full` and verify respective behaviors.
5. Close Issue #7.

## Checklist

- [x] Issue intent matches the PR outcome.
- [x] Scope is strictly bounded.
- [x] Authority and invariants are explicit.
- [x] Tests and verification were actually executed.
- [x] Failure paths and negative behaviors were evaluated.
- [x] Security and tenant isolation boundaries were verified.
- [x] Observability additions are non-critical to business correctness.
- [x] Review findings were explicitly triaged (ACCEPTED / REJECTED / DEFERRED).
- [x] No secrets, private credentials, or temporary files are committed.
- [x] PR title follows Conventional Commits and is suitable as the squash commit subject on `main`.
