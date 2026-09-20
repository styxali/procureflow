# ProcureFlow PF-04 Issue

## Problem
ProcureFlow local validation is proven, but validation is not yet independently reproduced on GitHub-hosted infrastructure.

## Outcome
Add staged GitHub Actions validation plus local act simulation while preserving repository-owned validation commands, least privilege, immutable action pins, and cost-aware execution.

## Acceptance criteria
- [ ] One authoritative staged GitHub Actions workflow exists.
- [ ] Draft PR workflow runs allocate no hosted runner jobs.
- [ ] Ready PR executes Quick validation only.
- [ ] main executes Quick followed by Deep validation.
- [ ] workflow_dispatch mode=quick executes Quick only.
- [ ] workflow_dispatch mode=full executes Quick followed by Deep.
- [ ] Deep cannot run after failed Quick.
- [ ] pnpm ci:quick, ci:deep and ci:full are repository-owned commands.
- [ ] PF-03 compiled API smoke is reused rather than duplicated.
- [ ] External actions are pinned to immutable 40-hex commit SHAs.
- [ ] Workflow token permissions are read-only and least privilege.
- [ ] Checkout credentials are not persisted.
- [ ] pull_request_target is absent.
- [ ] PR jobs use no secrets.
- [ ] No self-hosted runner is used.
- [ ] Frozen-lockfile installation is used remotely.
- [ ] Stale runs are cancelled.
- [ ] Local act draft/ready/manual quick/manual full behavior is proved.
- [ ] Repository verifier rejects moving action tags.
- [ ] ADR-0004 and CI guide document the contract.
- [ ] Ready-PR GitHub-hosted Quick passes.
- [ ] Post-merge main Quick and Deep pass.
- [ ] Manual remote quick and full dispatch pass.

## Non-goals
No PostgreSQL, Prisma, Testcontainers, RabbitMQ, Redis, OIDC, application telemetry, container-image delivery, Azure deployment, self-hosted runner jobs, CodeQL, dependency review, or load testing.

## Authority and invariants
- Repository scripts own validation semantics.
- GitHub Actions orchestrates repository commands rather than reimplementing them.
- act is local feedback and is not equivalent to GitHub-hosted proof.
- No CI job requires secrets or write permissions.
- Untrusted pull_request code must never execute on a self-hosted runner.
- Maintainer owns Git and GitHub operations.
- Local automation must not execute git, gh, hub, or modify .git.

## Evidence
docs/evidence/PF-04/
