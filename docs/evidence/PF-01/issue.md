title:	Establish repository governance and contribution workflow
state:	OPEN
author:	styxali (Ali Elb)
labels:	documentation, governance
comments:	0
assignees:	styxali (Ali Elb)
projects:
milestone:
issue-type:
parent:
sub-issues:
sub-issues-completed:
blocked-by:
blocking:
number:	1
--
## Problem

ProcureFlow has a repository scaffold and several pre-governance bootstrap commits, but it does not yet have one executable, source-controlled engineering contract governing issues, branches, implementation, verification, review, evidence, repository settings, and merge.

The repository must also distinguish clearly between capabilities that are implemented now, planned later, demonstrated by evidence, or not yet demonstrated.

## Outcome

Establish the repository governance and delivery workflow that all later ProcureFlow PRs will follow.

PF-01 will establish:

- the ProcureFlow Engineering Game;
- issue-driven development;
- short-lived issue-linked branches;
- Draft PRs;
- maintainer ownership of Git/GitHub operations and final engineering decisions;
- bounded implementation authority;
- counter-verification and risk and failure-mode review;
- finding triage;
- contribution and review contracts;
- CODEOWNERS routing;
- ADR discipline;
- Git/GitHub workflow documentation;
- source-controlled desired main-branch policy;
- reproducible repository settings;
- local governance verification;
- evidence conventions;
- truthful public README/scaffold claims;
- squash-merge workflow and post-merge proof.

## Current Repository Reality

The following commits predate governance and remain part of truthful project history:

- `e427529` — bootstrap ProcureFlow monorepo
- `b3c42cb` — README correction
- `bea0d6d` — Azure runner smoke-test workflow
- `e066e67` — direct self-hosted-runner test workflow

The two workflow files are historical bootstrap experiments only.

They are not PF-01 CI implementation and PF-01 will not modify, execute, expand, or operationalize them.

The repository currently has no registered self-hosted runner.

GitHub-hosted Actions are the intended default CI execution environment when CI is introduced later.

The Azure VM remains outside PF-01 scope and will not be started or operated for this work.

## Scope

- Engineering Game;
- PF-01 canonical workflow;
- contribution guidelines;
- branch and commit conventions;
- pull-request template;
- code ownership/routing;
- trunk-based-development ADR;
- Git/GitHub workflow guide;
- local repository verification;
- source-controlled desired main ruleset;
- reproducible GitHub merge settings;
- evidence structure;
- public-documentation truthfulness;
- controlled negative verification;
- risk and failure-mode review and finding triage;
- post-merge verification.

## Non-goals

PF-01 does not implement:

- application code;
- TypeScript/Jest/ESLint/Prettier tooling;
- GitHub Actions CI;
- `act`;
- self-hosted runners;
- PostgreSQL or Prisma;
- RabbitMQ;
- Redis;
- RLS;
- authentication/authorization;
- OpenTelemetry;
- AI runtime integration;
- Azure deployment;
- benchmarks;
- required branch-protection approvals.

The two historical Azure workflow files are not modified by PF-01.

## Authority / Invariants

- Ali owns Git/GitHub history and final engineering decisions.
- Automation may inspect, plan, edit explicitly approved files, run approved non-Git verification, and perform reviews.
- Automation must not execute `git`, `gh`, `hub`, manipulate `.git`, create branches, stage, commit, push, open/merge PRs, or fabricate evidence.
- `main` is the authoritative integrated source branch.
- Normal changes reach `main` through PRs.
- Squash merge is the normal merge method.
- Repository is solo-maintained; verification relies on explicit automated checks and disciplined self-review.
- CI success is not claimed before CI exists.
- Evidence is never fabricated.
- Public claims must distinguish implemented behavior from planned direction.

## Acceptance Criteria

- [ ] `docs/workflows/00-procureflow-engineering-game.md` is canonical and consistent with current strategy.
- [ ] `docs/workflows/PF-01-repository-governance.md` matches actual repository state.
- [ ] `CONTRIBUTING.md` defines the development contract.
- [ ] `.github/pull_request_template.md` defines the PR review contract.
- [ ] `.github/CODEOWNERS` defines ownership/routing without implying independent approval.
- [ ] ADR-0001 records trunk-based development and squash merge.
- [ ] `docs/guides/github-workflow.md` documents the issue-to-merge lifecycle.
- [ ] `.github/rulesets/main.json` defines the desired main-branch policy.
- [ ] Unsupported GitHub ruleset enforcement is labelled policy-only.
- [ ] `scripts/github/apply-repository-governance.sh` applies supported repository settings reproducibly.
- [ ] `scripts/repository/verify.sh` verifies governance state without invoking Git.
- [ ] A controlled negative test proves the verifier can fail.
- [ ] `pnpm repo:check` exists.
- [ ] `pnpm check` includes repository verification.
- [ ] Squash merge is enabled.
- [ ] Merge commits are disabled.
- [ ] Rebase merge is disabled.
- [ ] Head branches are deleted after merge.
- [ ] README/scaffold documentation distinguishes current implementation from planned architecture.
- [ ] Stale BullMQ and `act` planning references are removed where applicable.
- [ ] Risk and failure-mode review is completed.
- [ ] Findings are explicitly triaged.
- [ ] Real evidence is recorded.
- [ ] PF-01 merges through a squash PR.
- [ ] `main` is verified after merge before Issue #1 closes.

## Evidence

PF-01 evidence lives under:

`docs/evidence/PF-01/`

Only executed evidence is committed.

Post-merge proof is posted after merge to the merged PR and Issue #1; it is not fabricated in advance.

## Current GitHub Limitation

The repository is currently private and GitHub's ruleset API returned HTTP 403 under the current repository/account configuration.

Therefore PF-01 may source-control the desired ruleset as policy, but must not claim active ruleset enforcement until GitHub actually supports and applies it.
