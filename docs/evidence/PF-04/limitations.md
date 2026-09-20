# PF-04 Platform and CI Limitations

Captured: Sat Sep 19 19:15:00 +01 2026

## 1. Remote CI Proof Status
* **Remote Hosted Proof is Pending:** Remote GitHub-hosted execution has NOT occurred yet. The implementation is complete locally and verified via `act` dry-run simulation, but actual execution on GitHub-hosted runners will only occur once the repository maintainer pushes commits, marks PR #8 ready for review, merges to `main`, and tests manual dispatches.
* **No Premature CI Passing Claims:** Local command success (`pnpm ci:full`, `pnpm check`) must never be conflated with or reported as "GitHub Actions CI passed."

## 2. Local `act` Simulation Boundaries
* **Feedback Only:** `act` provides rapid local DAG parsing and event simulation; it is not authoritative remote proof.
* **Container Environment Disparities:** Differences between local Docker desktop (especially on Apple Silicon / macOS arm64) and official GitHub-hosted `ubuntu-latest` VMs mean subtle OS-level behavioral differences can exist.
* **Apple Silicon Flag:** `scripts/ci/run-act.sh` automatically supplies `--container-architecture linux/amd64` when running on Darwin arm64.

## 3. GitHub Actions UI Availability
* **Workflow Dispatch Constraint:** The `workflow_dispatch` manual trigger only appears in the GitHub Actions UI once `.github/workflows/ci.yml` is merged into the default branch (`main`). It cannot be triggered remotely via the web UI from a feature/topic branch until merged.

## 4. Historical Runner Infrastructure
* **Azure Infrastructure Status:** The Azure VM (`github-runner-vm`) in resource group `github-runner-rg` remains stopped and powered off. No active self-hosted runner is registered with GitHub Actions for this repository.
* **Obsolete Workflow Removal:** Pre-governance experimental workflows (`azure-runner-smoke.yml`, `self-hosted-direct-test.yml`) have been removed from the working tree so that `.github/workflows/ci.yml` stands as the sole authoritative workflow. Historical commits retain their record in Git history.

## 5. GitHub Ruleset Policy Limitation
* **Ruleset Enforcement:** The repository is private on a GitHub free/personal plan. Branch protection rulesets REST API returns HTTP 403.
* **Governance Status:** `.github/rulesets/main.json` remains a `POLICY-ONLY` specification. Merge constraints are enforced via repository settings.

## 6. Scope Boundaries (Non-Goals)
* No database or ORM layer (PostgreSQL, Prisma).
* No message brokers or background job queues (RabbitMQ, Redis, BullMQ).
* No authentication, authorization, OIDC, or multi-tenancy.
* No telemetry, OpenTelemetry, or Prometheus metrics.
* No container image delivery (Docker build/push to registry).
* No Azure deployment or cloud provisioning.
* No CodeQL, dependency review, or automated vulnerability scanning in this slice.
