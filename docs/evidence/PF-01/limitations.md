# PF-01 Current Limitations & Deferred Capabilities

This document records the truthful engineering status, current platform constraints, and deferred work for **PF-01 — Repository Governance and AI-Assisted Delivery**.

ProcureFlow follows a strict anti-fabrication invariant: capabilities are not claimed until their implementation pull requests, automated tests, and real execution evidence are permanently integrated into `main`.

---

## 1. Repository Visibility and GitHub Ruleset Enforcement

* **Repository Visibility**: The repository is currently **PRIVATE** (`{"visibility":"PRIVATE"}`).
* **Ruleset API Limitation**: Direct inspection of the repository ruleset REST endpoint (`gh api repos/styxali/procureflow/rulesets`) returns the known HTTP 403 plan limitation: `"Upgrade to GitHub Pro or make this repository public to enable this feature."`.
* **Policy-Only Classification**: Because GitHub ruleset enforcement is unavailable for this private repository/account configuration, the ruleset definition at `.github/rulesets/main.json` remains **POLICY-ONLY** (the desired source-controlled policy definition). It is NOT actively enforced by GitHub.
* **Deferred Enforcement**: Active enforcement via GitHub rulesets remains deferred until the repository either transitions to public visibility or is hosted under an account tier that supports private branch rulesets.

---

## 2. GitHub Repository Settings Execution

* **Applied Settings**: The supported repository settings were applied successfully by the human maintainer (@styxali) via `scripts/github/apply-repository-governance.sh`:
  * Squash merge: **enabled** (`"squashMergeAllowed": true`)
  * Merge commits: **disabled** (`"mergeCommitAllowed": false`)
  * Rebase merge: **disabled** (`"rebaseMergeAllowed": false`)
  * Head branch deletion on merge: **enabled** (`"deleteBranchOnMerge": true`)
* **Execution Evidence**: Real human-executed evidence verifying these settings is recorded in `docs/evidence/PF-01/github-settings.md`.

---

## 3. Continuous Integration (CI) and Status Checks

* **PF-04 CI Deferred**: Continuous Integration workflows do not exist yet. They are scheduled for implementation in **PF-04 — CI Pipeline with GitHub-Hosted Actions**.
* **No Required Status Checks**: Because no authoritative CI pipeline currently exists, `.github/rulesets/main.json` deliberately does NOT specify required status checks. Pretending a required status check exists before PF-04 is explicitly prohibited.
* **Remote CI Authority**: GitHub-hosted Actions (`ubuntu-latest`) will serve as the default remote CI authority once PF-04 is implemented.

---

## 4. Runner and Cloud Infrastructure

* **Zero Registered Runners**: GitHub API evidence confirms zero registered self-hosted runners (`{"runners":[],"total_count":0}`).
* **Azure VM Status**: The Azure VM is powered OFF to avoid unnecessary cloud credit consumption. No Azure infrastructure, VM automation, or self-hosted runner configuration is operated or enabled in PF-01.
* **Historical Workflow Files**: The two existing workflow files (`.github/workflows/azure-runner-smoke.yml` and `.github/workflows/self-hosted-direct-test.yml`) are historical pre-governance bootstrap experiments and technical debt. They are not part of the PF-01 implementation, are not operationalized, and remain untouched.
* **Future Self-Hosted Consideration**: A self-hosted Azure runner is an optional future consideration only if an actual heavy workload later proves GitHub-hosted runners insufficient.

---

## 5. Domain, Application, and Data Stack

* **No Application Code**: No runnable application packages exist in `apps/` (`apps/api`, `apps/events`, `apps/worker`, `apps/web` are scaffold directories/contracts only).
* **No Database or ORM**: PostgreSQL schemas, Prisma ORM, migrations, and Row-Level Security (RLS) policies have not been created yet.
* **No Messaging Infrastructure**: RabbitMQ brokers, queues, exchanges, dead-letter pipelines, and outbox/inbox handlers do not exist yet.
* **No Cache Infrastructure**: Redis infrastructure has not been deployed or configured.
* **No Observability Pipeline**: OpenTelemetry instrumentation, trace collectors, metrics exporters, and dashboards have not been configured yet.
* **No AI Runtime**: AI providers, prompt schemas, evals, and runtime ports do not exist yet.
* **Foundation Scope**: PF-07 represents **Foundation Release 0** (the first integrated vertical slice of the business domain), not final project completion.

---

## 6. Review and Solo-Maintainer Reality

* **Zero Required Approvals**: In repository policy, required independent approving review count is configured as `0`.
* **Honest Review Model**: No fake independent human reviewer or artificial multi-seat approval workflow is fabricated.
* **Rigor Maintenance**: Engineering discipline is maintained through fail-closed local verifiers (`pnpm repo:check`), intentional human git staging, structured counter-verification, and explicit adversarial AI review passes with triaged findings (`ACCEPTED`, `REJECTED WITH REASON`, `DEFERRED WITH LINKED ISSUE`).
