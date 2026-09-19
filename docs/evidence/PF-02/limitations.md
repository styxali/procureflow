# PF-02 Platform and Tooling Limitations

Captured: Sat Sep 19 17:50:00 +01 2026

## 1. Remote CI Status
* **No Remote CI Pipeline**: Remote GitHub Actions CI does not exist yet. It is explicitly deferred to **PF-04** (Trunk CI and Verification Matrix).
* **Absence of Remote Checks**: The absence of remote checks or green badges must never be conflated with or described as "CI passing." All quality gates in PF-02 are strictly local offline gates executed via `pnpm check`.

## 2. Infrastructure and Runner State
* **Runner State**: Self-hosted Azure runner infrastructure is currently inactive and powered off. No active runner is registered with GitHub Actions for this repository.
* **Legacy Workflow Files**: Historical pre-governance smoke test workflow files (`.github/workflows/azure-runner-smoke.yml`, `self-hosted-direct-test.yml`) remain untouched and unexecuted.

## 3. GitHub Ruleset Policy Limitation
* **Ruleset Enforcement**: The repository is private on a GitHub free/personal plan. Branch protection rulesets REST API returns HTTP 403 (`"Upgrade to GitHub Pro or make this repository public to enable this feature."`).
* **Governance Status**: `.github/rulesets/main.json` remains a `POLICY-ONLY` specification. Merge settings (`squashMergeAllowed: true`, `mergeCommitAllowed: false`, `rebaseMergeAllowed: false`, `deleteBranchOnMerge: true`) are enforced via repository settings.

## 4. Toolchain and Architectural Boundaries
* **TypeScript Version**: `typescript` is exact-pinned to `5.9.3` to ensure full, unflagged compatibility with `typescript-eslint@8.70.0`.
* **Testing Architecture**: Jest 30 executes tests through `@swc/jest` native transformation. SWC deliberately strips types without semantic validation; `tsc --build --noEmit` serves as the mandatory independent semantic gate.
* **Initial Primitive Coverage**: 100% statement, branch, function, and line coverage is enforced and achieved strictly for `@procureflow/config`. Future packages will establish appropriate coverage targets based on architectural domain needs.

## 5. Scope Boundaries (Non-Goals)
* No application framework code (NestJS, Next.js).
* No database or ORM layer (PostgreSQL, Prisma).
* No messaging brokers or background job queues (RabbitMQ, Redis, BullMQ).
* No Docker containers or compose topology.
* No telemetry, cloud deployment, secrets management, or AI runtime integrations.
