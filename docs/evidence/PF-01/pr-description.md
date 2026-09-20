## Problem / Context

ProcureFlow started with a clean monorepo scaffold but lacked a formal, documented, and reproducible contribution workflow. Without explicit governance contracts, future development across database concurrency, messaging, observability, and AI integration could enter the repository through inconsistent branching, arbitrary commits, unreviewed merges, and untracked decisions.

Refs #1

---

## Outcome

This pull request establishes the core repository governance framework, maintainer ownership and execution boundaries, contribution standards, architectural integration contracts, and a 100% Git-free fail-closed local verification suite.

---

## Scope

### Included
* **Contribution Contract**: `CONTRIBUTING.md` defining issue-driven development, branch naming, Conventional Commits, early Draft PR discipline, squash merges, evidence capture, and counter-verification.
* **Code Ownership**: `.github/CODEOWNERS` routing repository reviews to `@styxali` without fabricating artificial multi-seat approvals.
* **Review Contract**: `.github/pull_request_template.md` standardizing PR quality and verification evaluation.
* **Trunk-Based ADR**: `docs/adr/0001-adopt-trunk-based-development.md` codifying trunk-based development with squash merge integration.
* **Workflow Guide**: `docs/guides/github-workflow.md` providing step-by-step CLI procedures for repository contributors.
* **Branch Protection Ruleset**: `.github/rulesets/main.json` versioning desired protection policy for `main` (`deletion`, `non_fast_forward`, `required_linear_history`, `pull_request` with squash only and 0 required approvals).
* **Repository Settings Automation**: `scripts/github/apply-repository-governance.sh` automating the four approved merge settings via GitHub CLI.
* **Local Offline Verifier**: `scripts/repository/verify.sh` providing a 100% Git-free, fail-closed verification suite integrated into `pnpm repo:check` and `pnpm check`.
* **Public Scaffold Alignment**: `README.md` and `apps/README.md` updated to truthfully separate current bootstrap status from planned architecture and remove obsolete BullMQ references.
* **Evidence Records**: `docs/evidence/PF-01/` capturing baseline state, test outputs, isolated negative drills, real GitHub settings application, limitations, review findings, and finding resolution.

### Explicitly Excluded
* CI workflows (deferred to PF-04).
* Application implementation code (`apps/api`, `apps/events`, `apps/worker`, `apps/web`).
* Database schemas, Prisma ORM, migrations, and PostgreSQL Row-Level Security (RLS).
* RabbitMQ messaging, Redis infrastructure, and OpenTelemetry observability.
* AI runtime ports, prompt schemas, and evaluation pipelines.
* Required pull-request approvals in GitHub settings (solo-maintainer phase).
* Azure resource operations and self-hosted runner management.

---

## Authority and Invariants

* **Maintainer Ownership Contract**: All Git and GitHub operations (`git`, `gh`, `hub`, `.git/`, staging, commits, pushes, PR lifecycle transitions, merges, repository settings) are owned exclusively by the project maintainer (`@styxali`).
* **Execution Boundaries**: Operations are restricted to inspecting approved files, proposing implementation plans, editing bounded files within approved slices, and executing offline non-Git checks. Automation never executes Git or fabricates evidence.
* **Git-Free Verifier**: `scripts/repository/verify.sh` does not execute `git`, `gh`, or `hub` either directly or indirectly.

---

## Architecture and Design

* **Trunk-Based Integration**: `main` is the sole authoritative integrated branch. Feature branches are short-lived and deleted upon merge.
* **Squash Merge Integration**: Every PR integrates via squash merge, creating a linear, bisectable commit history on `main` where each commit links to its PR and evidence record.
* **Fail-Closed Verification**: Local governance checks fail closed on any missing required contract file, invalid JSON syntax, unpinned runtime, or secret key file.

---

## Contracts (Mark N/A if not applicable)

- **HTTP**: N/A (no application endpoints implemented in PF-01).
- **Database**: N/A (no schemas or migrations in PF-01; PostgreSQL will own authoritative state in later PFs).
- **Events / Messages**: N/A (no message brokers in PF-01; RabbitMQ is planned messaging transport).
- **Schemas / Versions**:
  - `package.json` pins `private: true`, `engines.node: ">=24.18.0 <25"`, `packageManager: "pnpm@11.15.1"`.
  - `.github/rulesets/main.json` defines branch protection schema for `main`.
- **Configuration**: Root `.nvmrc` pins Node `24.18.0`; `pnpm-workspace.yaml` configures monorepo packages.

---

## Failure Modes (Mark N/A if not applicable)

- **Duplicate input / replay**: N/A
- **Stale / concurrent update**: Rebase check required before squash merge; GitHub settings enforce deletion of head branches on merge.
- **Timeout**: N/A
- **Dependency failure / outage**: Local verification (`scripts/repository/verify.sh`) is 100% offline and requires zero network access.
- **Partial result / crash recovery**: Scripts operate with `set -euo pipefail`. `scripts/github/apply-repository-governance.sh` is fully idempotent.

---

## Security and Tenant Isolation

- **Authentication / Authorization**: N/A (application security deferred to later PFs).
- **Tenant Isolation**: PostgreSQL Row-Level Security (RLS) is documented as future defense-in-depth isolation behind server-side authorization gates, not as application authorization.
- **Secrets & Credentials**: Filesystem scanner in `verify.sh` enforces absence of accidental `.env`, unapproved `.env.*`, `*.pem`, `*.key`, `*.p12`, and `*.pfx` files outside `.git` and `node_modules`.
- **Code Ownership**: `.github/CODEOWNERS` routes review responsibility across all repository paths to `@styxali`.

---

## Observability

- **Logs**: Local verification scripts provide structured `[PASS]` and `[FAIL]` console output with descriptive error messages directed to `stderr`.
- **Metrics**: N/A
- **Traces & Context**: N/A

---

## Test and Verification Evidence

### Local / Unit Tests
* `pnpm repo:check`: Passed all 7 check suites with exit code `0` (`docs/evidence/PF-01/test-output.txt`).
* `pnpm check`: Successfully executes `pnpm run repo:check && pnpm run check:workspace` with exit code `0`.
* `bash -n`: Shell syntax verified clean on all bash scripts.

### Negative Drills
* Executed isolated negative drill in temporary directory (`docs/evidence/PF-01/negative-test-output.txt`). Removing a required governance file (`CONTRIBUTING.md`) caused `verify.sh` to fail closed with exit code `1`.

### Benchmark Evidence (Mark N/A unless making a performance claim)
- N/A

---

## Data and Migration Compatibility (Mark N/A if not applicable)

- **Schema changes**: N/A
- **Migration & lock analysis**: N/A
- **Rollback / containment strategy**: Linear squash merge history on `main` enables clean `git revert` or bisect if necessary.

---

## Engineering Review and Verification Record

- **Implementation plan review**: Comprehensive PF-01 implementation plan proposed and approved prior to execution.
- **Review approval**: Slices 0, 1, 2, 3, 4A, and 4B approved and staged/committed incrementally.
- **Counter-verification**: Negative failure drills conducted in isolated temporary environments.
- **Risk and failure-mode review**: Full risk and failure-mode review conducted across 10 dimensions, documented in `docs/evidence/PF-01/review-findings.md`.
- **Finding triage & resolution**: All 5 findings triaged and resolved in `docs/evidence/PF-01/finding-resolution.md`.

---

## Review Findings and Resolution

* **PF01-REV-001 (LOW)**: `ACCEPTED — PF-01 FIX`. Aligned illustrative snippet in `docs/workflows/PF-01-repository-governance.md` with the four core approved repository settings.
* **PF01-REV-002 (LOW)**: `DEFERRED — PF-04`. Floating action tags in historical Azure workflows recorded as pre-governance bootstrap debt; SHA pinning deferred to PF-04 CI.
* **PF01-REV-003 (INFO)**: `NO ACTION / INFORMATIONAL`. Host Node engine warning documented; runtime pinning preserved.
* **PF01-REV-004 (INFO)**: `NO ACTION / INFORMATIONAL`. Ruleset `"enforcement": "active"` confirmed as desired policy definition; POLICY-ONLY classification preserved.
* **PF01-REV-005 (INFO)**: `ACCEPTED — PF-01 FIX`. Replaced example live Markdown links in `PF-01-repository-governance.md` with literal code path references to eliminate broken relative link warnings.

---

## Limitations and Deferred Work

* **GitHub Ruleset Enforcement (POLICY-ONLY)**: GitHub returns HTTP 403 on ruleset endpoints for this private repository under the current account tier. `.github/rulesets/main.json` remains source-controlled policy only. Active enforcement is deferred until the repository is public or the account plan supports rulesets.
* **Continuous Integration**: PF-04 CI does not exist yet. No required status checks are specified in rulesets.
* **Runner Infrastructure**: Zero self-hosted runners are registered. Azure VM is powered off. Historical workflow files remain untouched bootstrap artifacts.
* **Domain & Application Code**: No application packages, database schemas, messaging infrastructure, or AI runtime exist in PF-01.
* **Solo-Maintainer Model**: Zero required approvals are configured. No fictitious independent reviewer is claimed.

Full limitation details are recorded in [`docs/evidence/PF-01/limitations.md`](docs/evidence/PF-01/limitations.md).

---

## Reviewer Focus

1. Verify that `scripts/repository/verify.sh` contains zero Git/GitHub execution and operates 100% offline.
2. Confirm that public documentation (`README.md`, `apps/README.md`) makes truthful claims and separates implemented capabilities from planned architecture.
3. Review `docs/evidence/PF-01/github-settings.md` to confirm the four supported merge settings were successfully applied and the ruleset HTTP 403 response was handled honestly.

---

## Post-Merge Verification

Execute the following verification on `main` immediately after squash merge:

```bash
git switch main
git fetch origin --prune
git pull --ff-only
pnpm repo:check
pnpm check
git branch -vv
git ls-remote --heads origin chore/1-repository-governance
```

Post verified output to Issue #1 before closing it.

---

## Checklist

- [x] Issue intent matches the PR outcome.
- [x] Scope is strictly bounded.
- [x] Authority and invariants are explicit.
- [x] Tests and verification were actually executed.
- [x] Failure paths and negative behaviors were evaluated.
- [x] Security and tenant isolation boundaries were verified.
- [x] Observability additions are non-critical to business correctness.
- [x] Review findings were explicitly triaged (ACCEPTED / DEFERRED / NO ACTION).
- [x] No secrets, private credentials, or temporary files are committed.
- [x] PR title follows Conventional Commits and is suitable as the squash commit subject on `main`.
