# PF-01 Starting State

Captured: Sat Sep 19 15:39:23 +01 2026

## Repository
```text
/Users/dev/Desktop/Ali/Projects/procureflow
## chore/1-repository-governance...origin/chore/1-repository-governance
?? docs/workflows/
origin	https://github.com/styxali/procureflow.git (fetch)
origin	https://github.com/styxali/procureflow.git (push)

* chore/1-repository-governance e066e67 [origin/chore/1-repository-governance] Add self-hosted runner direct test workflow
  main                          e066e67 [origin/main] Add self-hosted runner direct test workflow

* e066e67 (HEAD -> chore/1-repository-governance, origin/main, origin/chore/1-repository-governance, origin/HEAD, main) Add self-hosted runner direct test workflow
* bea0d6d Add Azure runner smoke test workflow
* b3c42cb (docs): fix README content
* e427529 chore(repo): bootstrap ProcureFlow monorepo
```

## GitHub Repository
```json
{"defaultBranchRef":{"name":"main"},"deleteBranchOnMerge":false,"mergeCommitAllowed":true,"nameWithOwner":"styxali/procureflow","rebaseMergeAllowed":true,"squashMergeAllowed":true,"viewerPermission":"ADMIN","visibility":"PRIVATE"}
```

## Issue
```text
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

ProcureFlow has a clean monorepo bootstrap but no documented or reproducible contribution workflow.

Without an explicit governance contract, future work could enter the repository through inconsistent branches, commits, pull requests, merge methods, and review expectations.

## Goal

Establish the repository workflow that every future application, database, infrastructure, and documentation change will follow.

## Scope

- contribution guidelines;
- branch and commit conventions;
- pull-request template;
- code ownership;
- trunk-based development ADR;
- GitHub workflow guide;
- repository validation script;
- repository merge settings;
- optional main-branch ruleset when supported by the GitHub plan.

## Out of Scope

- application code;
- CI workflows;
- issue forms;
- dependency automation;
- security scanning;
- required status checks;
- required pull-request approvals.

## Acceptance Criteria

- [ ] `CONTRIBUTING.md` defines the development contract.
- [ ] `.github/pull_request_template.md` defines the PR review contract.
- [ ] `.github/CODEOWNERS` identifies current ownership.
- [ ] ADR-0001 documents the branching and merge decision.
- [ ] A GitHub workflow guide contains exact `git` and `gh` commands.
- [ ] A local verification script checks repository governance files.
- [ ] The root `pnpm check` command includes repository verification.
- [ ] Squash merge is enabled.
- [ ] Merge commits are disabled.
- [ ] Rebase merge is disabled.
- [ ] Head branches are deleted after merge.
- [ ] Main-branch rules are applied when the current GitHub plan supports them.
- [ ] Unsupported enforcement is reported honestly rather than treated as active.

## Verification

- Run `pnpm check`.
- Inspect the staged diff.
- Create this change through an issue-linked branch.
- Open a draft pull request.
- Mark it ready only after local verification.
- Squash merge the pull request.
```

## Linked Branch
```text
chore/1-repository-governance	https://github.com/styxali/procureflow/tree/chore/1-repository-governance
```

## Existing Workflows
```text
Azure Self-Hosted Runner Smoke Test	active	334426108
Self-Hosted Runner Direct Test	active	334430571
```

## Self-Hosted Runners
```json
{"runners":[],"total_count":0}
```

## Runtime
```text
v24.18.0
11.15.1
```

## Historical Pre-Governance Commits
```text
bea0d6d Add Azure runner smoke test workflow
 .github/workflows/azure-runner-smoke.yml | 85 ++++++++++++++++++++++++++++++++
 1 file changed, 85 insertions(+)
e066e67 Add self-hosted runner direct test workflow
 .github/workflows/self-hosted-direct-test.yml | 26 ++++++++++++++++++++++++++
 1 file changed, 26 insertions(+)
```

## GitHub Ruleset Limitation

The repository is currently private.

A repository-ruleset API request returned HTTP 403 with GitHub indicating that
the feature requires making the repository public or upgrading the applicable
GitHub plan.

Therefore PF-01 does not claim active GitHub ruleset enforcement.

A desired ruleset may be maintained in source control as policy/configuration,
but enforcement remains labelled unsupported until GitHub actually applies it.
