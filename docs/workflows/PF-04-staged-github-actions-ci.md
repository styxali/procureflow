# ProcureFlow PF-04 — Staged GitHub Actions CI and Local act

**Project:** PF-04
**Status:** Approved for implementation
**Depends on:** PF-01 through PF-03 merged and verified

## Outcome
Make the already-proven local engineering contract reproducible on GitHub-hosted runners while keeping Draft PR cost near zero and preserving local act feedback.

## Execution model

DRAFT PR
  workflow may exist, but Quick and Deep runner jobs are skipped

READY PR
  Quick only

MAIN
  Quick then Deep

MANUAL quick
  Quick only

MANUAL full
  Quick then Deep

## Repository-owned commands
- pnpm ci:quick
- pnpm ci:deep
- pnpm ci:full

GitHub Actions and act must orchestrate these commands rather than duplicate their semantics.

## Quick
Quick is the inexpensive pull-request gate.
It should include repository verification, formatting, linting and type checking.

## Deep
Deep is the more expensive runtime/test proof.
It should include coverage, build, PF-03 compiled API smoke and any other already-proven deep local gate.

## Full
Full is Quick followed by Deep.

## Workflow security
- ordinary pull_request only; never pull_request_target
- contents: read only
- no write-all
- no id-token write
- no package write
- no secrets required
- checkout credentials not persisted
- no interpolation of untrusted PR title/body into shell
- no self-hosted runner jobs
- all external actions pinned to full immutable 40-hex SHAs

## Cost control
- Draft PR jobs are skipped before runner allocation
- obsolete runs cancel through workflow concurrency
- Ready PR runs Quick only
- Deep runs on main or explicit manual full

## act contract
Provide local commands for:
- act list
- draft PR simulation
- ready PR simulation
- manual quick simulation
- manual full simulation

act is feedback only. GitHub-hosted execution remains the remote proof authority.

## Existing historical workflows
The old Azure/self-hosted smoke workflows are pre-governance bootstrap artifacts.
PF-04 must either remove them if they no longer serve a truthful purpose or clearly isolate them from the authoritative CI contract.
Do not register, start, document or target a self-hosted runner in PF-04.

## Verification
Static workflow checks must prove immutable action pins, least privilege, no secrets, no pull_request_target, no self-hosted runner, frozen installation and concurrency cancellation.

A controlled negative probe must temporarily replace one action SHA with a moving tag and prove repository verification rejects it, then restore the valid workflow.

## Remote acceptance
- Ready PR: Quick passes, Deep skipped
- main after merge: Quick passes, Deep passes
- workflow_dispatch quick: Quick passes, Deep skipped
- workflow_dispatch full: Quick passes, Deep passes

## Non-goals
No database, broker, Redis, OIDC, application telemetry, Docker image delivery, Azure deployment, self-hosted CI job, CodeQL, dependency review or load benchmark.

## Merge
Squash only after local command proof, act proof, risk and failure-mode review and real Ready-PR GitHub-hosted Quick proof.
After merge, prove main Quick+Deep and manual quick/full before closing the issue.
