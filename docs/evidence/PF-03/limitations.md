# PF-03 Platform and Architectural Limitations

Captured: Sat Sep 19 18:25:00 +01 2026

## 1. Remote CI Status
* **No Remote CI Pipeline**: Remote GitHub Actions CI does not exist yet. It is explicitly deferred to **PF-04** (Trunk CI and Verification Matrix).
* **Absence of Remote Checks**: The absence of remote checks, status checks, or green badges must never be conflated with or described as "CI passing." All quality gates in PF-03 are strictly local offline gates executed via `pnpm check` and `scripts/repository/verify.sh`.

## 2. Infrastructure and Runner State
* **Runner State**: Self-hosted Azure runner infrastructure is currently inactive and powered off. No active runner is registered with GitHub Actions for this repository.
* **Legacy Workflow Files**: Historical pre-governance smoke test workflow files (`.github/workflows/azure-runner-smoke.yml`, `.github/workflows/self-hosted-direct-test.yml`) remain untouched and unexecuted.

## 3. GitHub Ruleset Policy Limitation
* **Ruleset Enforcement**: The repository is private on a GitHub free/personal plan. The branch protection rulesets REST API returns HTTP 403 (`"Upgrade to GitHub Pro or make this repository public to enable this feature."`).
* **Governance Status**: `.github/rulesets/main.json` remains a `POLICY-ONLY` specification. Merge settings (`squashMergeAllowed: true`, `mergeCommitAllowed: false`, `rebaseMergeAllowed: false`, `deleteBranchOnMerge: true`) are enforced via repository settings.

## 4. Architectural Boundaries and Health Probe Scope
* **Liveness vs. Readiness**: Only the process liveness probe (`GET /health/live`) is implemented in PF-03. Readiness probing (`GET /health/ready`) does not exist and returns HTTP 404 (proven via acceptance tests).
* **Zero Dependency Coupling**: The liveness probe proves process responsiveness and event-loop reachability only. It deliberately does not inspect or depend on any external dependency (database, cache, message broker, downstream services, or disk).
* **Zero Information Disclosure**: The liveness response strictly exposes `{ "status": "ok", "service": "procureflow-api" }`. It does not disclose hostname, environment variables, build SHA, version, uptime, tenant information, credentials, or network topology.
* **Adapter Neutrality**: The controller adheres to NestJS standard return paradigms and does not inject or couple to raw Express `Response` or `@Res()` decorators, preserving adapter portability.

## 5. Toolchain and Testing Boundaries
* **NestJS Version Selection**: `@nestjs/*` packages are exact-pinned to `11.2.5`. NestJS 12 converted all packages to pure ES Modules (`"type": "module"`), which is incompatible with Jest 30 CommonJS test execution under `@swc/jest` without experimental Node loader flags. NestJS 11 is the production LTS release maintaining native CommonJS compatibility.
* **Coverage Scope**: 100% statement, branch, function, and line coverage is enforced and achieved strictly for the initial runtime surface (`AppModule`, `HealthModule`, `HealthController`). `main.ts` is deliberately excluded from Jest unit coverage because its process bootstrap, signal handlers, and exit behavior are verified through the standalone compiled TCP smoke runner (`scripts/api/smoke-compiled.mjs`). 100% coverage is not a permanent universal repository standard.
* **Compiled Process Smoke Authority**: Verification of the production artifact (`node apps/api/dist/main.js`) runs through an isolated loopback TCP client, verifying bounded startup, real HTTP status and payload, bounded graceful shutdown under `SIGTERM`, socket release, and non-zero exit on bootstrap failure without secret leakage.

## 6. Scope Boundaries (Non-Goals)
* No readiness probe (`GET /health/ready`).
* No database or ORM layer (PostgreSQL, Prisma).
* No message brokers or background job queues (RabbitMQ, Redis, BullMQ).
* No authentication, authorization, OIDC, or multi-tenancy.
* No telemetry, OpenTelemetry, Prometheus metrics, or structured logging frameworks.
* No Docker containers, Dockerfile, or docker-compose topology.
* No cloud deployment or infrastructure-as-code (Azure, Terraform, Bicep).
* No AI/LLM runtime integrations.
