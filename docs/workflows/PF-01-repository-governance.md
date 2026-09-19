# ProcureFlow PF-01 — Establish Repository Governance and AI-Assisted Delivery

## Complete issue-to-merge workflow for the existing repository

**Project ID:** PF-01
**Intended GitHub issue:** #1
**PR title:** `chore(repo): establish repository governance`
**Branch:** `chore/1-repository-governance`
**Risk:** repository process / governance
**Canonical format:** Markdown in Git
**Governing protocol:** `docs/workflows/00-procureflow-engineering-game.md`

> This PR establishes the operating system that every later ProcureFlow PR will use.

---

# 0. Why PF-01 is special

PF-01 is the bootstrap transition from an already-created repository into the permanent ProcureFlow engineering workflow.

The repository already exists. We do **not** create a new repository, rewrite `main`, or pretend that the bootstrap commits were produced under governance that did not exist yet.

The current verified pre-PF-01 history is:

```text
e066e67d1436665d7914dbd9fb46752c1f77d091
Add self-hosted runner direct test workflow

bea0d6d85edc56448dce5a0411a7179cedcf5214
Add Azure runner smoke test workflow

b3c42cb1b88091f60bb382185a936c81a41eee86
(docs): fix README content

e42752915361ff9b36be65ed18b75ffa782b82eb
chore(repo): bootstrap ProcureFlow monorepo
```

Current verified branch state:

```text
HEAD / origin/chore/1-repository-governance
    e066e67

main / origin/main
    e066e67
```

The governance branch is synchronized with current `origin/main` at `e066e67`.

There is currently no registered self-hosted runner (`{"runners":[],"total_count":0}`). The Azure VM is intentionally powered OFF to avoid unnecessary Azure credit consumption.

The two workflows (`azure-runner-smoke.yml` and `self-hosted-direct-test.yml`) are manual `workflow_dispatch` experiments. They are pre-governance historical evidence and must not be rewritten away, but PF-01 does not execute, modify, expand, or operationalize them. GitHub-hosted Actions will be the default CI execution environment when CI is introduced in PF-04; an Azure self-hosted runner remains an optional future choice only if an actual heavy workload proves GitHub-hosted runners insufficient.

## Historical honesty rule

Do not rewrite those bootstrap commits to make the project appear as if issue-driven PR governance existed from the first commit.

The truthful history is:

```text
bootstrap repository
    -> README correction
    -> Azure self-hosted runner smoke experiment
    -> direct self-hosted runner experiment
    -> PF-01 establishes governance
    -> all later work follows the governed flow
```

That is a stronger portfolio signal than manufactured history.

---

# 1. Problem

ProcureFlow has a repository scaffold but does not yet have one executable, source-controlled engineering contract governing:

- issues;
- branches;
- Draft PR timing;
- commit boundaries;
- human versus AI authority;
- tests and counter-verification;
- review findings;
- evidence;
- merge policy;
- repository settings;
- post-merge verification.

Without PF-01, later work could be technically strong but enter GitHub through inconsistent or unverifiable processes.

The current README also describes future architecture before the system exists. PF-01 must make public claims explicitly distinguish:

```text
implemented now
planned later
demonstrated by evidence
not yet demonstrated
```

---

# 2. Outcome

After PF-01:

```text
GitHub Issue #1
    -> pre-governance runner experiments classified honestly
    -> governance branch fast-forwarded to current main without rewriting history
    -> correctly linked short-lived branch
    -> ProcureFlow Engineering Game committed
    -> PF-01 workflow committed
    -> honest root README
    -> CONTRIBUTING.md
    -> PR review template
    -> CODEOWNERS
    -> ADR-0001
    -> GitHub workflow guide
    -> source-controlled main ruleset
    -> reproducible GitHub settings script
    -> executable repository verifier
    -> negative verifier proof
    -> Draft PR evolved through the work
    -> Antigravity plan-only review
    -> cross-verification
    -> adversarial review
    -> finding triage
    -> final local evidence
    -> Ready PR
    -> squash merge
    -> verified main
```

Governance becomes effective **after PF-01 merges**.

Future PRs may then assume the repository workflow exists.

---

# 3. Issue identity

Use:

```text
Roadmap ID: PF-01
GitHub issue: #1, if #1 is still available / already correct
PR title: chore(repo): establish repository governance
Branch: chore/1-repository-governance
```

Do not rename an unrelated issue merely to force it to be #1.

If issue #1 already exists, inspect it before continuing.

If issue #1 does not exist and GitHub assigns a different number when the issue is created, keep:

```text
PF-01
```

as the stable roadmap identity and update the GitHub issue/branch number honestly.

---

# 4. Scope

## In scope

PF-01 establishes:

- the AI-assisted engineering game as repository policy;
- issue-driven development;
- short-lived branches;
- Draft PRs;
- intentional commit discipline;
- human ownership of Git/GitHub operations;
- bounded Antigravity implementation authority;
- cross/counter-verification;
- adversarial review;
- finding disposition;
- squash-merge policy;
- contribution guidance;
- PR template;
- CODEOWNERS;
- trunk-based-development ADR;
- Git/GitHub workflow guide;
- source-controlled main ruleset;
- reproducible GitHub settings application;
- local repository verification;
- controlled negative verification;
- evidence structure;
- truthful README language;
- current-repository reconciliation;
- historical classification of the two pre-governance Azure runner workflow commits;
- documentation of current GitHub plan/ruleset enforcement limitations.

## Explicitly out of scope

PF-01 does **not** add:

- NestJS;
- TypeScript testing;
- application source code;
- PostgreSQL;
- Prisma;
- RabbitMQ;
- Redis;
- Next.js;
- OpenTelemetry;
- runtime logging;
- runtime metrics;
- runtime tracing;
- creating or hardening the permanent CI workflow;
- modifying the two existing pre-governance Azure runner experiment workflows except for an emergency security correction;
- hosted CI;
- permanent self-hosted runner policy/workloads;
- Azure deployment;
- ACR;
- application security scanning;
- dependency automation;
- benchmark results;
- runtime SLOs.

Those arrive incrementally in later PRs.

PF-01 must not claim those capabilities already exist.

---

# 5. Authority and invariants

## Repository authority

```text
main
```

is the authoritative integrated source branch.

A feature branch is temporary implementation space.

A PR is the review/evidence surface.

The final squash commit represents one coherent engineering decision on `main`.

## Human authority

The human owner controls:

- `git`;
- `gh`;
- issue creation;
- branch creation/reconciliation;
- staging;
- commits;
- pushes;
- PR state;
- finding disposition;
- merge;
- repository settings;
- release claims.

Antigravity never owns repository history.

## AI authority

Antigravity may:

- inspect approved files;
- plan;
- edit bounded approved files;
- run approved non-Git checks;
- perform verification;
- review;
- implement accepted findings.

Antigravity may not:

- execute `git`, `gh`, `hub`, or manipulate `.git` (including indirectly through scripts or tools);
- create, delete, or rename branches;
- stage files;
- commit;
- push;
- open, edit, or merge PRs;
- change GitHub repository settings;
- silently broaden scope;
- claim unexecuted evidence.

## Governance invariants

After PF-01:

1. Normal work starts from an issue.
2. Normal work uses a short-lived issue-linked branch.
3. Normal changes reach `main` through a PR.
4. The PR starts Draft when useful, not only after implementation is finished.
5. Feature-branch commits are coherent learning/review units.
6. `main` uses squash merges.
7. Merge commits are disabled.
8. Rebase merges are disabled as the normal repository merge method.
9. Head branches are deleted after merge.
10. `main` history is linear.
11. Direct pushes to `main` are outside the normal workflow.
12. No required independent approval is fabricated while the repository is solo-maintained.
13. Ruleset enforcement is claimed only if GitHub actually supports and applies it.
14. CI success is never claimed before CI exists.
15. Evidence is never fabricated.
16. AI review findings cannot silently disappear.
17. Public README claims distinguish current evidence from future intent.

---

# 6. Current repository reconciliation

PF-01 is being adopted into an existing repository with four bootstrap-era commits, not two.

## Current expected scaffold

The repository currently contains approximately:

```text
.github/
  workflows/
    azure-runner-smoke.yml
    self-hosted-direct-test.yml
  rulesets/

apps/
  README.md

docs/
  adr/
  guides/
    README.md

infra/
  README.md

packages/
  README.md

scripts/
  github/
  repository/

.editorconfig
.gitattributes
.gitignore
.nvmrc
package.json
pnpm-lock.yaml
pnpm-workspace.yaml
README.md
```

`node_modules/` may exist locally but must remain untracked.

A local inspection helper such as `stats.sh` is not part of PF-01 and must not be accidentally committed.

## Pre-governance runner experiments

`origin/main` already contains two manual workflows:

```text
Azure Self-Hosted Runner Smoke Test
Self-Hosted Runner Direct Test
```

Current characteristics observed before PF-01:

```text
both use workflow_dispatch only
one wakes/deallocates the Azure VM through Azure OIDC
one directly targets [self-hosted, linux, x64, azure-ci]
registered runner currently exists but is offline
```

Known bootstrap debt to preserve honestly for PF-04:

```text
moving action tags are used
OIDC id-token permission is declared at workflow scope
these workflows are smoke experiments, not protected merge CI
no permanent hosted-vs-self-hosted policy exists yet
```

PF-01 documents this state. PF-04 owns the permanent CI/runner design and hardening.

## Current branch status

The branch:

```text
chore/1-repository-governance
```

has already been synchronized with current `origin/main` at commit `e066e67`. It includes the full historical lineage: monorepo bootstrap, README correction, and the two pre-governance runner workflow experiments.

---

# 7. Starting-state and runtime verification gate

## Why now

Governance must be applied to the repository that actually exists, verifying runtime prerequisites before work proceeds.

## Verify the runtime first

The repository declares Node 24.18.0.

Run:

```bash
cd ~/projects/procureflow

nvm use
node --version
pnpm --version
```

Expected at the captured baseline:

```text
node: v24.18.0
pnpm: 11.15.1
```

Do not perform PF-01 verification under Node 25 while the repository contract requires Node 24.

## Verify branch synchronization

Confirm that the working branch matches `origin/main`:

```bash
git fetch origin --prune
git status --short --branch
test "$(git merge-base HEAD origin/main)" = "$(git rev-parse origin/main)" \
  && echo "governance branch is synchronized with current main"
```

## Working-tree cleanliness

Before PF-01 implementation begins, local inspection helpers must not pollute the PR. The working tree should contain only intentional evidence and workflow files.

## What this teaches

Historical honesty does not mean manufacturing a sanitized commit graph. It means preserving real commits, understanding divergence, and keeping the branch properly synchronized with `main` through documented, non-destructive steps.

---

# 8. Verify GitHub context

Run:

```bash
gh auth status

gh repo view \
  --json nameWithOwner,visibility,defaultBranchRef,viewerPermission \
  --jq '{
    repository: .nameWithOwner,
    visibility: .visibility,
    defaultBranch: .defaultBranchRef.name,
    permission: .viewerPermission
  }'
```

Confirm:

```text
repository: styxali/procureflow
defaultBranch: main
permission: ADMIN
```

Do not assume repository visibility. Record the actual value in PF-01 evidence.

---

# 9. Create governance labels

Create only labels needed by PF-01:

```bash
gh label create governance \
  --description "Repository policy, delivery workflow, and engineering governance" \
  --color 5319E7 \
  --force

gh label create documentation \
  --description "Documentation-only or documentation-led changes" \
  --color 0075CA \
  --force

gh label create architecture \
  --description "Architecture decisions, contracts, and structural changes" \
  --color D4C5F9 \
  --force
```

Inspect:

```bash
gh label list --search "governance documentation architecture"
```

---

# 10. Issue synchronization gate

## Verified Issue #1 state

GitHub Issue #1 already exists:
- Title: `Establish repository governance and contribution workflow`
- State: `OPEN`
- Assignee: `@styxali`
- Labels: `governance`, `documentation`
- Linked branch: `chore/1-repository-governance`

The issue body has been updated by Ali on GitHub to match the approved PF-01 intent, scope, non-goals, authority, acceptance criteria, evidence requirements, and current GitHub platform limitations.

The raw snapshot is preserved in:

```text
docs/evidence/PF-01/issue.md
```

No duplicate issue creation command is required.

---

# 11. Branch linkage verification

The working branch:

```text
chore/1-repository-governance
```

is already linked to Issue #1 on GitHub.

The PR will reference:

```text
Refs #1
```

rather than automatic closure, because Issue #1 closure requires post-merge verification on `main`.

---

# 12. Evidence bootstrap

Create:

```bash
mkdir -p \
  docs/workflows \
  docs/evidence/PF-01
```

Create `docs/evidence/PF-01/before.md` from **actual command output**, not copied expectations.

It should record:

```text
date/time
repository
visibility
current branch
HEAD
main SHA
origin/main SHA
branch SHA
git status
recent git log
current top-level tree
known pre-governance commits
known limitations
```

Useful commands:

```bash
date
git status --short
git branch -vv
git log --oneline --decorate --graph -10
git ls-tree --name-only HEAD
gh repo view --json nameWithOwner,visibility,defaultBranchRef,viewerPermission
```

Do not store credentials, access tokens, or sensitive environment output.

---

# 13. Canonical workflow files introduced by PF-01

PF-01 introduces:

```text
docs/workflows/
  00-procureflow-engineering-game.md
  PF-01-repository-governance.md
```

## Bootstrap recursion rule

These two workflow documents existed outside the repository before PF-01 so that PF-01 could be designed.

The first PF-01 commit brings them into the repository.

After that commit:

```text
the repository copy becomes canonical
```

Future edits happen through normal governed PRs.

---

# 14. README truthfulness correction

The current repository is a scaffold.

Do not describe already-implemented behavior as:

```text
production-grade
event-driven
observable
AI-enabled
deployed
```

unless the corresponding evidence exists.

Recommended opening language:

```markdown
# ProcureFlow

ProcureFlow is a staff-level backend engineering portfolio project being built incrementally in public repository history.

Its business surface is intentionally small so the repository can demonstrate production engineering depth across database correctness, multi-tenancy, reliable messaging, observability, failure recovery, performance, guarded AI integration, and cloud delivery.

The repository does not claim those capabilities before their corresponding PRs and evidence exist.

See:

- [Engineering Game](docs/workflows/00-procureflow-engineering-game.md)
- [Contributing](CONTRIBUTING.md)
- [GitHub Workflow](docs/guides/github-workflow.md)
```

## Planned architecture language

The README may describe **planned** architecture, but every unimplemented section must be clearly labeled:

```text
Planned
```

Do not leave BullMQ in the planned architecture merely because an older roadmap mentioned it.

Current direction is:

```text
NestJS
PostgreSQL / Prisma
RabbitMQ
Redis for non-authoritative ephemeral concerns
Next.js thin workbench later
OpenTelemetry stack later
guarded AI capability later
Azure delivery later
```

PF-01 is allowed to correct stale bootstrap README wording because truthful public claims are part of repository governance.

---

# 15. Governance contracts to create

PF-01 creates:

```text
.github/
  CODEOWNERS
  pull_request_template.md
  rulesets/
    main.json

CONTRIBUTING.md

docs/
  adr/
    0001-adopt-trunk-based-development.md
  guides/
    github-workflow.md
  workflows/
    00-procureflow-engineering-game.md
    PF-01-repository-governance.md
  evidence/
    PF-01/
      before.md

scripts/
  github/
    apply-repository-governance.sh
  repository/
    verify.sh
```

`package.json` and `README.md` are updated.

---

# 16. CONTRIBUTING.md contract

`CONTRIBUTING.md` must explain the normal path:

```text
sync main
    -> issue
    -> issue-linked branch
    -> first reviewable proof/contract
    -> coherent commit
    -> push
    -> Draft PR
    -> Antigravity plan-only
    -> human approval
    -> bounded implementation slices
    -> focused tests
    -> counter-verification
    -> human diff inspection
    -> coherent commits
    -> full verification
    -> adversarial review
    -> finding triage
    -> corrective slices
    -> final review
    -> Ready
    -> squash merge
    -> verify main
```

It must also document:

- branch naming;
- Conventional Commit-style subjects;
- intentional staging;
- RED/GREEN when appropriate;
- real infrastructure for infrastructure claims;
- AI ownership boundaries;
- Draft/Ready transitions;
- updating from `main`;
- squash merge;
- emergency fix path;
- no direct `main` push in the normal path.

## Branch names

```text
feat/<issue>-<description>
fix/<issue>-<description>
test/<issue>-<description>
refactor/<issue>-<description>
perf/<issue>-<description>
docs/<issue>-<description>
chore/<issue>-<description>
ci/<issue>-<description>
build/<issue>-<description>
security/<issue>-<description>
```

## Commit subjects

Examples:

```text
docs(workflow): adopt AI-assisted engineering protocol
docs(repo): define contribution and review governance
chore(repo): automate GitHub governance settings
test(repo): add governance verification
test(repo): prove governance verifier fails closed
fix(repo): address governance review findings
docs(evidence): record PF-01 governance proof
```

---

# 17. Pull-request template contract

Create `.github/pull_request_template.md`.

The template should contain:

```markdown
## Problem / Context

## Outcome

## Scope
### Included
### Explicitly excluded

## Authority and invariants

## Architecture / design

## Contracts
- HTTP:
- database:
- events/messages:
- schemas/versions:
- configuration:

## Failure behavior
- duplicate:
- stale/concurrent:
- timeout:
- dependency failure:
- retry/replay:
- partial/ambiguous:

## Security / tenant impact
- authentication:
- authorization:
- tenant isolation:
- secrets/sensitive data:
- negative tests:

## Observability
- logs:
- metrics:
- traces:
- correlation/causation:
- dashboards/alerts:
- sensitive/high-cardinality exclusions:

## Test evidence
### RED / baseline
### GREEN
### Integration / contract
### Concurrency / failure
### Security
### E2E

## Benchmark evidence
Not applicable unless this PR makes a performance claim.

## Data / migration compatibility
- schema:
- migration:
- locking:
- compatibility window:
- rollback / roll-forward:

## AI-assisted engineering record
- plan-only review:
- human approval:
- counter-verification:
- adversarial review:
- finding dispositions:

## Deployment / rollout
- order:
- feature flag:
- configuration:
- health verification:
- containment / rollback:

## Documentation / evidence

## Known limitations

## Reviewer focus

## Post-merge verification

## Checklist
- [ ] Issue intent still matches implementation.
- [ ] Scope is coherent.
- [ ] Authority/invariants are explicit.
- [ ] Required tests are real and passing.
- [ ] Failure paths were considered.
- [ ] Security/tenant impact was checked.
- [ ] Observability is not correctness-critical.
- [ ] AI findings were triaged.
- [ ] No secret/private environment file is committed.
- [ ] PR title is suitable as the squash commit subject.
```

Use `Not applicable` honestly rather than inventing content.

---

# 18. CODEOWNERS contract

Create `.github/CODEOWNERS`:

```text
# Default owner
* @styxali

# Repository governance
/.github/ @styxali
/CONTRIBUTING.md @styxali

# Architecture, workflows, evidence, operations
/docs/adr/ @styxali
/docs/guides/ @styxali
/docs/workflows/ @styxali
/docs/evidence/ @styxali
/docs/runbooks/ @styxali
/docs/incidents/ @styxali

# Applications
/apps/ @styxali

# Shared packages
/packages/ @styxali

# Infrastructure and automation
/infra/ @styxali
/scripts/ @styxali

# Workspace / dependency boundaries
/package.json @styxali
/pnpm-lock.yaml @styxali
/pnpm-workspace.yaml @styxali
```

## Solo-maintainer rule

CODEOWNERS expresses ownership routing.

It does **not** mean:

```text
independent approval occurred
```

PF-01 keeps required approving review count at zero.

When a real independent reviewer exists, governance may evolve in a later PR.

---

# 19. ADR-0001 contract

Create:

```text
docs/adr/0001-adopt-trunk-based-development.md
```

Decision:

```text
main is the trunk
short-lived issue branches
PR-based normal path
squash merge
linear main history
branch deletion after merge
Draft PRs early
feature-branch commits remain reviewable
human owns Git/GitHub authority
AI may assist only inside bounded workflow
```

Alternatives to record:

- Git Flow;
- long-lived feature branches;
- merge commits;
- rebase merge as default;
- direct-to-main workflow;
- autonomous AI Git operations.

Consequences must include:

- intermediate branch commits do not survive as independent `main` commits;
- PR body/evidence therefore matters;
- large changes must be decomposed;
- solo review requires disciplined self-review and adversarial tooling;
- platform enforcement may differ by GitHub plan.

Use the actual acceptance date when the ADR is created.

Do not backdate it merely to match the bootstrap commits.

---

# 20. GitHub workflow guide

Create:

```text
docs/guides/github-workflow.md
```

It must teach the exact normal lifecycle:

1. synchronize `main`;
2. create issue;
3. create linked branch;
4. capture baseline;
5. create first reviewable slice;
6. verify;
7. stage intentionally;
8. commit;
9. push;
10. open Draft PR;
11. run Antigravity plan-only;
12. human approves/corrects;
13. implement bounded slice;
14. run focused tests;
15. counter-verify;
16. inspect diff;
17. commit/push;
18. repeat;
19. full verification;
20. adversarial review;
21. triage;
22. fix accepted findings;
23. reverify;
24. mark Ready;
25. inspect checks;
26. update/rebase from `main` when required;
27. squash merge;
28. synchronize `main`;
29. perform post-merge verification;
30. attach post-merge proof.

## Rebase update rule

Preferred:

```bash
git fetch origin --prune
git rebase origin/main
git push --force-with-lease
```

Never use plain:

```bash
git push --force
```

---


## Current observed GitHub merge state before PF-01

```text
squash merge: enabled
merge commits: enabled
rebase merge: enabled
head branch deletion: disabled
ruleset enforcement: unavailable while repository is private under current plan/configuration
```

PF-01 will change merge settings through the documented governance path; it must not claim the desired state before those settings are actually applied and re-read from GitHub.

# 21. Intended main ruleset

Create:

```text
.github/rulesets/main.json
```

Initial PF-01 ruleset:

```json
{
  "name": "main-protection",
  "target": "branch",
  "enforcement": "active",
  "bypass_actors": [],
  "conditions": {
    "ref_name": {
      "include": [
        "~DEFAULT_BRANCH"
      ],
      "exclude": []
    }
  },
  "rules": [
    {
      "type": "deletion"
    },
    {
      "type": "non_fast_forward"
    },
    {
      "type": "required_linear_history"
    },
    {
      "type": "pull_request",
      "parameters": {
        "allowed_merge_methods": [
          "squash"
        ],
        "dismiss_stale_reviews_on_push": false,
        "require_code_owner_review": false,
        "require_last_push_approval": false,
        "required_approving_review_count": 0,
        "required_review_thread_resolution": true
      }
    }
  ]
}
```

## Important: no required CI checks yet

PF-01 does not create a CI workflow.

Therefore the ruleset must **not** pretend a required status check exists.

The later CI PR may add required checks after the workflow exists and has stable check names.

---

# 22. GitHub settings application script

Create:

```text
scripts/github/apply-repository-governance.sh
```

Responsibilities:

1. fail if `git` or `gh` is unavailable;
2. resolve repository root;
3. verify GitHub authentication;
4. print repository identity;
5. enable Issues;
6. enable squash merge;
7. disable merge commits;
8. disable rebase merge;
9. set squash message behavior;
10. delete head branches after merge;
11. allow PR branch updates;
12. validate `.github/rulesets/main.json`;
13. inspect ruleset API availability;
14. create or update `main-protection`;
15. report policy-only mode honestly if unavailable;
16. show active default-branch rules when possible.

The script uses standard GitHub CLI commands (`gh repo edit`) to apply repository settings. If calling the ruleset REST API directly, exact verification of the currently supported GitHub API version is a human execution-time gate; do not hard-code unverified version headers.

## Required repository edit

The current GitHub CLI supports:

```bash
gh repo edit \
  --enable-issues \
  --enable-squash-merge \
  --enable-merge-commit=false \
  --enable-rebase-merge=false \
  --squash-merge-commit-message=pr-title-description \
  --delete-branch-on-merge \
  --allow-update-branch
```

Do not alter repository visibility in this script.

---

# 23. Repository verification script

Create:

```text
scripts/repository/verify.sh
```

It must fail closed when governance state is incomplete.

Minimum checks:

## Required files

```text
.github/CODEOWNERS
.github/pull_request_template.md
.github/rulesets/main.json
CONTRIBUTING.md
docs/adr/0001-adopt-trunk-based-development.md
docs/guides/github-workflow.md
docs/workflows/00-procureflow-engineering-game.md
scripts/github/apply-repository-governance.sh
scripts/repository/verify.sh
```

## Executable scripts

```text
scripts/github/apply-repository-governance.sh
scripts/repository/verify.sh
```

## Root package contract

- `private=true`;
- pinned `packageManager` using pnpm;
- workspace includes `apps/*`;
- workspace includes `packages/*`.

## JSON validity

- `.github/rulesets/main.json`;
- `package.json`.

## Shell syntax

```bash
bash -n scripts/github/apply-repository-governance.sh
bash -n scripts/repository/verify.sh
```

## Secret/file hygiene (filesystem scan)

Perform a scoped filesystem inspection of workspace directories (excluding `node_modules/`, `.git/`, and build directories):
- reject unapproved `.env*` files (allowing only `.env.example`);
- reject filenames ending with common private-key forms (`.pem`, `.key`, `.p12`, `.pfx`).

Note: This is an offline directory scan with documented limitations. Tracked-secret index verification is handled separately as a human Git gate.

## Required governance text

Verify key contracts exist via grep:
- CODEOWNERS defines `@styxali` default owner;
- PR template contains "Authority and invariants", "Observability", and "AI-assisted engineering record";
- CONTRIBUTING explicitly defines human Git/GitHub ownership and bounded AI authority;
- ADR-0001 records trunk-based development and squash merge.

## Git-independence invariant

`scripts/repository/verify.sh` must NEVER invoke `git` (no `git diff`, `git status`, `git ls-files`, `git diff --check`).
Whitespace, patch hygiene, and staged-diff checks are human-only pre-commit and pre-merge gates.

---

# 24. Connect verification to pnpm

Preserve existing package scripts.

Add:

```json
{
  "scripts": {
    "repo:check": "bash scripts/repository/verify.sh"
  }
}
```

The intended root contract evolves toward:

```text
pnpm check
```

At PF-01, if the bootstrap already has:

```text
check:workspace
```

then use:

```text
pnpm repo:check && pnpm run check:workspace
```

Do not delete or replace existing useful bootstrap checks.

Inspect before editing:

```bash
node -p "require('./package.json').scripts"
```

---

# 25. Test plan for PF-01

PF-01 is governance/infrastructure policy, so behavioral application tests do not yet exist.

## Required local checks

```text
JSON syntax
shell syntax
repository verifier
workspace/root package contract
tracked-secret filename checks
required file checks
git whitespace check
GitHub settings inspection
ruleset inspection when supported
```

## Controlled negative test

Prove that the repository verifier can actually reject invalid state.

One safe example is corrupting the ruleset file temporarily and restoring it.

After the verifier exists and the valid state passes:

```bash
tmp_file="$(mktemp)"
cp .github/rulesets/main.json "$tmp_file"

restore_ruleset() {
  cp "$tmp_file" .github/rulesets/main.json
  rm -f "$tmp_file"
}

trap restore_ruleset EXIT

printf '{\n' > .github/rulesets/main.json

if pnpm repo:check; then
  echo "ERROR: verifier accepted malformed ruleset"
  exit 1
else
  echo "EXPECTED: verifier rejected malformed ruleset"
fi

restore_ruleset
trap - EXIT

pnpm repo:check
```

Expected:

```text
malformed ruleset -> verifier fails
restored ruleset  -> verifier passes
```

Capture the real output.

## Not applicable yet

Do **not** run or claim:

```text
unit tests
NestJS integration tests
PostgreSQL tests
RabbitMQ tests
Redis tests
runtime security tests
runtime observability tests
k6
protected PR CI
permanent GitHub Actions CI contract
trusted heavy-runner policy
Azure application deployment
```

Those capabilities do not exist yet.

This is deliberate roadmap evolution.

---

# 26. Benchmark expectations

Not applicable.

PF-01 makes no runtime performance claim.

Do not add artificial benchmark numbers.

---

# 27. Migration / compatibility

Not applicable to application/database schema.

Repository-policy compatibility concern:

```text
GitHub plan / repository visibility may limit enforcement
```

The source-controlled contract still exists, but unsupported enforcement must be reported as:

```text
policy only
```

rather than:

```text
protected
```

---

# 28. Security review

PF-01's security surface is repository/process security.

Review:

- accidental `.env` tracking;
- private-key-like files;
- unsafe GitHub script behavior;
- accidental visibility changes;
- admin bypass guidance;
- fabricated CODEOWNER approval;
- ruleset claims unsupported by the current GitHub plan;
- Antigravity executing Git/GitHub actions;
- secrets in evidence;
- untrusted fork code on future self-hosted runners.

PF-01 must document the runner security reality:
- workflows are `workflow_dispatch`-only and not automatically triggered by pull requests;
- no self-hosted runner is currently registered;
- the Azure VM is intentionally powered OFF;
- PF-01 will not start or operate the Azure VM and will not intentionally consume Azure VM compute for this work;
- if a self-hosted runner is ever justified by a real heavy workload in the future, it must never automatically execute arbitrary untrusted fork code.

---

# 29. Observability for PF-01

Runtime observability is not implemented.

PF-01 uses **repository evidence**, not OpenTelemetry.

Observable process evidence includes:

```text
issue URL/number
branch
commit IDs
PR URL/number
repository settings
ruleset state
pre-governance workflow classification
verification output
negative verification output
review findings
finding dispositions
merge SHA
post-merge verification
```

Do not add OpenTelemetry merely to instrument repository scripts.

---

# 30. Evidence plan

Use:

```text
docs/evidence/PF-01/
```

Before merge, create only evidence that actually exists.

Recommended:

```text
before.md
issue.md
test-output.txt
negative-test-output.txt
github-settings.md
review-findings.md
finding-resolution.md
pr-description.md
limitations.md
```

Do **not** pre-populate fake **protected CI success** evidence:

```text
github-actions-pass.txt
benchmark.md
deployment.md
```

because PF-01 does not create the permanent CI/deployment capabilities. The two existing manual bootstrap workflows are historical pre-governance artifacts and are not evidence that protected CI exists.

## Post-merge evidence

A merged SHA cannot be known before merge.

Do not create a fake pre-merge `post-merge.md`.

After merge, attach the real post-merge proof to the merged PR and Issue #1 comment.

A later evidence/index PR may materialize historical post-merge summaries in Git if useful.

This avoids a second meaningless commit whose only purpose is to reference the commit that already merged it.

---

# 31. Antigravity plan-only gate

Run after:

- current state is verified;
- issue exists;
- branch is correct;
- workflow documents are available.

Prompt:

```text
You are planning ProcureFlow PF-01 — Repository Governance.

Do not modify files.
Do not execute git, gh, hub, or any Git/GitHub operation.

Read the current repository, especially:
- README.md
- package.json
- pnpm-workspace.yaml
- .gitignore
- .github/
- docs/
- scripts/
- docs/workflows/00-procureflow-engineering-game.md
- docs/workflows/PF-01-repository-governance.md
- docs/evidence/PF-01/before.md

Then report:

1. The exact current repository state relevant to PF-01.
2. Any mismatch between this workflow and the existing scaffold.
3. Exact files PF-01 should create or modify.
4. Any stale README claims that need correction.
5. The governance invariants that must be enforced in docs/scripts.
6. The exact local verification strategy available before CI exists.
7. GitHub-plan assumptions that must remain conditional.
8. Security risks in governance scripts/evidence.
9. Any ambiguity that requires Ali's decision.
10. Explicitly deferred work.

Do not implement.

Do not suggest application features, database work, RabbitMQ, Redis, AI product features, observability runtime, CI, or Azure work inside PF-01.
```

---

# 32. Human approval gate

Record one:

```text
APPROVED AS WRITTEN
APPROVED WITH CORRECTIONS
REJECTED / REPLAN
```

If corrections change this workflow materially, update the repository copy before implementation proceeds.

---

# 33. Implementation Slice 0 — Adopt the engineering game

## Purpose

Bring the new canonical AI-assisted workflow into the existing repository and correct public bootstrap claims.

## Allowed files

```text
docs/workflows/00-procureflow-engineering-game.md
docs/workflows/PF-01-repository-governance.md
docs/evidence/PF-01/before.md
docs/evidence/PF-01/issue.md
```

## Forbidden scope

No README changes in Slice 0 (deferred to Slice 1).
No governance scripts yet.
No application/toolchain/runtime implementation.

## Antigravity implementation prompt

```text
Implement PF-01 Slice 0 only.

Do not execute git, gh, hub, or modify .git.

Allowed files:
- docs/workflows/00-procureflow-engineering-game.md
- docs/workflows/PF-01-repository-governance.md
- docs/evidence/PF-01/before.md
- docs/evidence/PF-01/issue.md

Requirements:
- reconcile the Engineering Game and PF-01 workflow to match current approved strategy;
- preserve actual current-state evidence;
- make no product, script, configuration, or README changes in this slice.

Run only approved non-Git checks.
Report changed files and results.
```

## Human inspection

```bash
git status --short
git diff --stat
git diff
git diff --check
```

## Commit 1

Stage intentionally:

```bash
git add \
  docs/workflows/00-procureflow-engineering-game.md \
  docs/workflows/PF-01-repository-governance.md \
  docs/evidence/PF-01/before.md \
  docs/evidence/PF-01/issue.md
```

Inspect:

```bash
git diff --cached --stat
git diff --cached
git diff --check
```

Commit:

```bash
git commit -m "docs(workflow): adopt AI-assisted engineering protocol"
```

## Why this commit boundary

The branch first records **the rules of the game** before implementing the mechanisms that enforce them.

---

# 34. Push and open the Draft PR

Push the first coherent commit:

```bash
git push -u origin HEAD
```

Create the Draft PR **now**, not at the end.

Use:

```bash
cat > /tmp/pf-01-pr.md <<EOF
## Problem / Context

ProcureFlow has a repository scaffold but no executable, source-controlled governance and AI-assisted delivery workflow.

Refs #${ISSUE_NUMBER}

## Outcome

Establish the contribution, review, verification, evidence, GitHub-settings, and merge contracts that all later PRs will follow.

## Current state

This PR is the transition from the two pre-governance bootstrap commits into the governed workflow.

## Scope

### Included
- Engineering Game
- truthful README alignment
- contribution/review contracts
- CODEOWNERS
- ADR-0001
- GitHub workflow guide
- source-controlled ruleset
- reproducible GitHub settings
- local governance verification
- counter-verification
- adversarial review/evidence

### Excluded
- application code
- CI workflow
- database/broker/Redis
- runtime telemetry
- benchmarks
- cloud deployment

## Reviewer focus

1. Does the workflow tell the truth about what is and is not implemented?
2. Is human versus AI authority explicit?
3. Does repository enforcement fail honestly when GitHub-plan features are unavailable?
4. Does verification prove repository policy rather than merely document it?

## Post-merge verification

Verify main, repository settings, ruleset status, and the squash commit; then attach proof to the PR and Issue #${ISSUE_NUMBER}.
EOF
```

Create:

```bash
gh pr create \
  --draft \
  --base main \
  --head "chore/${ISSUE_NUMBER}-repository-governance" \
  --title "chore(repo): establish repository governance" \
  --body-file /tmp/pf-01-pr.md
```

Inspect:

```bash
gh pr view
gh pr diff
```

## Why Draft now

The PR becomes the evolving engineering record.

Waiting until the implementation is complete would remove review context from the history.

---

# 35. Implementation Slice 1 — Contribution and review contracts

## Purpose

Define how humans and AI work inside the repository.

## Files

```text
CONTRIBUTING.md
.github/CODEOWNERS
.github/pull_request_template.md
docs/adr/0001-adopt-trunk-based-development.md
docs/guides/github-workflow.md
README.md
apps/README.md
.gitignore
```

## Required content

Use the contracts in Sections 16–20 of this workflow.

## Antigravity prompt

```text
Implement PF-01 Slice 1 only.

Do not execute git, gh, hub, or modify .git.

Create/update only:
- CONTRIBUTING.md
- .github/CODEOWNERS
- .github/pull_request_template.md
- docs/adr/0001-adopt-trunk-based-development.md
- docs/guides/github-workflow.md
- README.md
- apps/README.md
- .gitignore

Use the approved PF-01 workflow as authority.

Requirements:
- issue-driven trunk-based development;
- short-lived branches;
- intentional commits;
- Draft PR early;
- squash merge;
- human ownership of Git/GitHub;
- bounded Antigravity role (never stages files, never runs Git);
- cross-verification;
- adversarial review;
- finding triage;
- no fake reviewer or fake CI claims;
- CODEOWNERS defines routing only; zero required approvals is documented as repository/ruleset policy for solo maintainer;
- GitHub-hosted Actions as default CI authority;
- align README.md and apps/README.md to remove stale BullMQ references;
- clean .gitignore to remove .act-artifacts/ and trailing EOF;
- no runtime/product implementation.

Run applicable non-Git syntax/content checks.
Report changed files and results.
```

## Counter-verification

Antigravity review-only prompt:

```text
Counter-verify PF-01 Slice 1.

Do not edit files.
Do not execute git/gh.

Try to falsify these claims:
- the contribution guide matches the Engineering Game;
- the PR template captures authority, failure, security, observability, tests, and AI review;
- CODEOWNERS does not imply independent approval;
- ADR-0001 accurately reflects solo-maintainer trade-offs;
- the workflow does not claim CI or runtime capabilities that do not exist;
- no instruction grants Antigravity Git/GitHub authority;
- README and apps/README.md current/planned claims are honest and agree without BullMQ;
- .gitignore is free of act and stray EOF.

Report only concrete mismatches.
```

## Human inspection

```bash
git status --short
git diff --stat
git diff
git diff --check
```

## Commit 2

```bash
git add \
  CONTRIBUTING.md \
  .github/CODEOWNERS \
  .github/pull_request_template.md \
  docs/adr/0001-adopt-trunk-based-development.md \
  docs/guides/github-workflow.md \
  README.md \
  apps/README.md \
  .gitignore

git diff --cached --stat
git diff --cached
git diff --check

git commit -m "docs(repo): define contribution and review governance"

git push
```

---

# 36. Implementation Slice 2 — GitHub governance enforcement

## Purpose

Make repository settings reproducible rather than relying on undocumented UI state.

## Files

```text
.github/rulesets/main.json
scripts/github/apply-repository-governance.sh
```

## Requirements

- merge settings are deterministic;
- no visibility mutation;
- JSON source of truth exists;
- ruleset creation/update is idempotent;
- unsupported rulesets are reported honestly;
- no required CI checks yet;
- no fake independent approval;
- GitHub API errors outside the expected unsupported-plan case fail visibly.

## Antigravity prompt

```text
Implement PF-01 Slice 2 only.

Do not execute git, gh, hub, or modify .git.

Allowed files:
- .github/rulesets/main.json
- scripts/github/apply-repository-governance.sh

Requirements:
- use the PF-01 ruleset contract;
- squash only;
- linear history;
- prevent deletion/non-fast-forward on main when supported;
- zero required approvals while solo;
- resolved conversations required;
- no required status checks yet;
- use GitHub REST API version 2026-03-10;
- do not change repository visibility;
- fail honestly when enforcement cannot be applied;
- keep the script idempotent.

Run:
- python3 JSON validation
- bash -n

Do not call GitHub APIs yourself.
Report files/results.
```

## Human verification before commit

```bash
python3 -m json.tool .github/rulesets/main.json >/dev/null
bash -n scripts/github/apply-repository-governance.sh
git diff --check
```

## Commit 3

```bash
git add \
  .github/rulesets/main.json \
  scripts/github/apply-repository-governance.sh

git diff --cached --stat
git diff --cached

git commit -m "chore(repo): automate GitHub governance settings"

git push
```

---

# 37. Implementation Slice 3 — Repository verification

## Purpose

Turn the governance contract into a locally falsifiable check.

## Files

```text
scripts/repository/verify.sh
package.json
```

## Antigravity prompt

```text
Implement PF-01 Slice 3 only.

Do not execute git, gh, hub, or modify .git.

Allowed files:
- scripts/repository/verify.sh
- package.json

Requirements:
- verify required governance files;
- verify executable scripts;
- verify root package private=true;
- verify pnpm is pinned;
- verify apps/* and packages/* workspaces;
- validate JSON;
- validate shell syntax;
- scan filesystem for unapproved .env* files (allowing only .env.example);
- scan filesystem for private-key extensions (*.pem, *.key, *.p12, *.pfx);
- verify key governance headings/contracts;
- verify verify.sh is 100% Git-free (contains zero Git commands);
- preserve existing useful package scripts;
- expose repo:check and integrate it into the existing root check path.

Run the new verifier.
Report exact output.
```

## Human verification

```bash
chmod +x \
  scripts/github/apply-repository-governance.sh \
  scripts/repository/verify.sh

pnpm repo:check
pnpm check
git diff --check
```

## Commit 4

```bash
git add \
  scripts/repository/verify.sh \
  scripts/github/apply-repository-governance.sh \
  package.json

git diff --cached --stat
git diff --cached

git commit -m "test(repo): add governance verification"

git push
```

---

# 38. Controlled negative verification

Now prove the verifier rejects broken governance.

Run the controlled malformed-ruleset test from Section 25.

Capture real output:

```bash
mkdir -p docs/evidence/PF-01

# run the controlled test and tee its terminal output
```

The exact command may be wrapped in a temporary local helper, but do not commit a permanent fake-failure file merely for demonstration.

After restoration:

```bash
pnpm repo:check
git status --short
```

The working tree must contain only intentional evidence changes.

---

# 39. Apply GitHub governance

Only the human executes the GitHub mutation.

First inspect the script:

```bash
sed -n '1,260p' scripts/github/apply-repository-governance.sh
```

Then run:

```bash
./scripts/github/apply-repository-governance.sh
```

Inspect actual repository merge settings:

```bash
gh api repos/{owner}/{repo} \
  --jq '{
    allow_squash_merge,
    allow_merge_commit,
    allow_rebase_merge,
    squash_merge_commit_message,
    delete_branch_on_merge,
    allow_update_branch
  }'
```

Expected intent:

```text
squash merge: enabled
merge commits: disabled
rebase merge: disabled
head branch deletion: enabled
update branch: enabled
```

Inspect rules:

```bash
gh ruleset list
gh ruleset check --default
```

## Ruleset honesty

GitHub currently supports rulesets:

- on public repositories with GitHub Free;
- on public/private repositories with GitHub Pro, Team, Enterprise Cloud.

Current verified state before PF-01:

```text
repository visibility: PRIVATE
ruleset API: HTTP 403
GitHub response: upgrade the plan or make the repository public
classification: POLICY-ONLY
```

Until visibility/plan changes and enforcement is re-verified:

```text
record POLICY-ONLY
```

Do not write:

```text
main is protected
```

unless enforcement is actually visible.

Capture the result in:

```text
docs/evidence/PF-01/github-settings.md
```

---

# 40. Full local verification

Run:

```bash
pnpm repo:check
pnpm check

python3 -m json.tool .github/rulesets/main.json >/dev/null

bash -n scripts/github/apply-repository-governance.sh
bash -n scripts/repository/verify.sh

git diff --check
```

Inspect the entire branch:

```bash
git status --short

git diff --stat origin/main...HEAD
git diff origin/main...HEAD

git log --oneline --decorate --graph origin/main..HEAD
```

## CI status for PF-01

Explicitly record:

```text
LOCAL: required
GITHUB_HOSTED: no PR CI workflow yet (deferred to PF-04)
SELF_HOSTED_AZURE: not applicable; no runner registered; Azure VM is OFF
MANUAL_FAILURE_DRILL: repository verifier negative test
PERFORMANCE_ENVIRONMENT: not applicable
DEPLOYED_AZURE: not applicable
```

If `gh pr checks` reports:

```text
no checks reported
```

that means:

```text
CI does not exist yet
```

not:

```text
CI passed
```

---

# 41. Adversarial review gate

After normal verification, Antigravity switches to review-only mode.

Prompt:

```text
Review the complete ProcureFlow PF-01 PR as a strict Staff-level repository-governance,
security, delivery-process, testing, and portfolio-evidence reviewer.

Do not edit files.
Do not execute git, gh, hub, or any Git/GitHub operation.

Review the complete PF-01 change, not only the latest slice.

Check specifically for:

1. Documentation that claims capabilities ProcureFlow has not implemented.
2. Any Antigravity instruction that grants Git/GitHub authority.
3. Mismatch between Engineering Game, CONTRIBUTING, PR template, ADR, and GitHub guide.
4. Ruleset settings that pretend independent review exists.
5. Required CI/status checks before CI exists.
6. Unsafe repository visibility mutation.
7. GitHub scripts that silently swallow unexpected failures.
8. Ruleset enforcement claimed when the GitHub plan may not support it.
9. Verification that can pass while a required governance file/contract is absent.
10. Secret/private-key leakage through repository or evidence handling.
11. Commit/PR guidance that encourages giant commits or late PR creation.
12. Missing counter-verification/finding disposition semantics.
13. Invalid or stale GitHub CLI/API assumptions.
14. Any unnecessary product/runtime scope added to PF-01.
15. Any rewrite of pre-governance history intended to make the project look cleaner than it was.

Classify findings:
BLOCKER
IMPORTANT
OPTIONAL

For every finding provide:
- exact file/section;
- concrete failure scenario;
- smallest correction;
- exact proving check.

Do not invent findings to create activity.
```

Persist the report in:

```text
docs/evidence/PF-01/review-findings.md
```

---

# 42. Finding triage

For every finding, Ali records exactly one:

```text
ACCEPTED
REJECTED WITH REASON
DEFERRED WITH LINKED ISSUE
```

Persist:

```text
docs/evidence/PF-01/finding-resolution.md
```

No finding disappears.

---

# 43. Corrective slice

If there are accepted findings, use:

```text
Implement only the ACCEPTED PF-01 findings recorded in:
docs/evidence/PF-01/finding-resolution.md

Do not execute git, gh, hub, or modify .git.
Do not implement rejected findings.
Do not implement deferred findings.
Do not expand PF-01 scope.

For each accepted finding:
- make the smallest correction;
- add/update the exact proving verification;
- run focused non-Git checks;
- report exact changed files/results.
```

Human then:

```bash
git status --short
git diff --stat
git diff
pnpm repo:check
pnpm check
git diff --check
```

If a coherent corrective commit exists:

```bash
git add <accepted-finding-files>
git diff --cached --stat
git diff --cached

git commit -m "fix(repo): address governance review findings"

git push
```

Do not create an empty corrective commit merely to show that review happened.

---

# 44. Evidence commit

After real evidence exists, add only factual evidence.

Potential files:

```text
docs/evidence/PF-01/
  before.md
  issue.md
  implementation-notes.md
  test-output.txt
  negative-test-output.txt
  github-settings.md
  review-findings.md
  finding-resolution.md
  pr-description.md
  limitations.md
```

Update `pr-description.md` from the actual PR body/final reality.

Stage:

```bash
git add docs/evidence/PF-01

git diff --cached --stat
git diff --cached
git diff --check
```

Commit:

```bash
git commit -m "docs(evidence): record PF-01 governance proof"

git push
```

---

# 45. Final PR self-review

Review as if another engineer authored it.

## Scope

```bash
gh pr diff
```

Ask:

- Does every file belong to PF-01?
- Did runtime/product scope sneak in?
- Does the README distinguish planned from implemented?
- Are exact GitHub settings documented honestly?

## Commits

```bash
gh pr view \
  --json commits \
  --jq '.commits[] | {
    headline: .messageHeadline,
    oid: .oid
  }'
```

Expected logical story:

```text
docs(workflow): adopt AI-assisted engineering protocol
docs(repo): define contribution and review governance
chore(repo): automate GitHub governance settings
test(repo): add governance verification
[optional] fix(repo): address governance review findings
docs(evidence): record PF-01 governance proof
```

## Files

```bash
gh pr view \
  --json files \
  --jq '.files[].path'
```

## Issue reference

```bash
gh pr view --json body --jq '.body'
```

PF-01 intentionally uses:

```text
Refs #1
```

rather than auto-closing before post-merge verification.

## Verification

```bash
pnpm repo:check
pnpm check
git status --short
```

Expected:

```text
working tree clean
```

---

# 46. Ready-for-review gate

PF-01 may leave Draft only when:

- issue matches final scope;
- branch is correct;
- Engineering Game is committed;
- current-state evidence is factual;
- contribution contracts agree;
- README claims are honest;
- ruleset JSON validates;
- governance script validates;
- repository verifier passes;
- negative verifier proof exists;
- GitHub settings were inspected/applied honestly;
- adversarial review completed;
- findings triaged;
- accepted findings fixed/reverified;
- full diff reviewed;
- no secret/private file entered the PR;
- PR description matches reality.

Mark Ready:

```bash
gh pr ready
```

Inspect:

```bash
gh pr view \
  --json isDraft,state,mergeable,reviewDecision \
  --jq '{
    draft: .isDraft,
    state,
    mergeable,
    reviewDecision
  }'
```

Inspect checks:

```bash
gh pr checks
```

Expected at PF-01:

```text
possibly no checks reported
```

That is expected because CI is a later PR.

---

# 47. Pre-merge gate

Before merge:

```bash
git fetch origin --prune
```

If `main` moved, rebase intentionally:

```bash
git rebase origin/main
```

Then:

```bash
git push --force-with-lease
```

Re-run:

```bash
pnpm repo:check
pnpm check
git diff --check
```

Reinspect:

```bash
gh pr diff
gh pr view
```

Confirm PR title:

```text
chore(repo): establish repository governance
```

because it will become the squash commit subject.

Do not use:

```text
--admin
```

to bypass requirements in the normal path.

---

# 48. Merge

Human command:

```bash
gh pr merge --squash --delete-branch
```

PF-01's branch commits remain available in the PR history.

`main` receives one coherent squash decision.

---

# 49. Post-merge proof

## Synchronize

```bash
git switch main
git fetch origin --prune
git pull --ff-only

git status --short
git log --oneline --decorate --graph -10
```

Verify the expected squash commit is present.

## Verify repository locally from main

```bash
pnpm repo:check
pnpm check
```

## Verify GitHub settings

```bash
gh api repos/{owner}/{repo} \
  --jq '{
    allow_squash_merge,
    allow_merge_commit,
    allow_rebase_merge,
    delete_branch_on_merge,
    allow_update_branch
  }'

gh ruleset list
gh ruleset check --default || true
```

## Verify branch cleanup

```bash
git branch -vv
git ls-remote --heads origin \
  "chore/${ISSUE_NUMBER}-repository-governance"
```

## Attach real post-merge proof

Add a comment to the PR or Issue #1 containing:

```text
merge SHA
main verification result
repository settings result
ruleset enforcement classification
known limitations
next PR
```

Example:

```bash
gh issue comment "$ISSUE_NUMBER" --body-file /tmp/pf-01-post-merge.md
```

Only after this proof exists:

```bash
gh issue close "$ISSUE_NUMBER"
```

If post-merge verification fails:

```text
do not close the issue
```

Open/follow the smallest corrective path.

---

# 50. PF-01 limitations to record honestly

Expected limitations after PF-01:

- no CI workflow yet; GitHub-hosted Actions will be the default remote CI in PF-04;
- two manual pre-governance Azure runner workflows exist as historical artifacts;
- no self-hosted runner is registered or operated; the Azure VM is intentionally powered OFF to prevent credit consumption;
- no application code;
- no runtime telemetry;
- no database;
- no broker;
- no Redis;
- no runtime security controls;
- no benchmarks;
- no Azure deployment;
- solo maintainer means no independent approval;
- ruleset enforcement depends on actual GitHub visibility/plan.

These are deliberate roadmap stages, not failures.

---

# 51. What PF-01 teaches

PF-01 is intentionally more than "add CONTRIBUTING.md".

It teaches:

- why issue intent precedes implementation;
- why branches are temporary;
- why Draft PRs open early;
- why branch commits and squash-main history serve different purposes;
- why AI cannot own repository history;
- why verification should be falsifiable;
- why a review finding needs a disposition;
- why repo settings should be reproducible;
- why platform enforcement and written policy are different;
- why no-checks is not the same as passing CI;
- why public portfolio claims must point to evidence;
- why existing history should not be rewritten to manufacture professionalism.

---

# 52. Next dependency

After PF-01 merges and post-merge proof succeeds, future ProcureFlow PRs may assume:

```text
issue-driven workflow exists
short-lived branch policy exists
Draft PR workflow exists
human/Antigravity authority is defined
commit discipline is defined
cross-verification exists
adversarial review exists
finding triage exists
squash merge is repository policy
governance files are locally verifiable
GitHub merge settings are reproducible
main ruleset intent is source-controlled
evidence conventions exist
```

The next PR may build the TypeScript/testing/tooling foundation **under this governance**.

It may not pretend CI, application, database, broker, observability, or cloud capabilities already exist.

---

# 53. Source and freshness note

This workflow was rebuilt from:

- the original ProcureFlow Repository Governance plan;
- the ProcureFlow AI-Assisted Engineering Game;
- the current repository state supplied before implementation.

GitHub CLI and repository-ruleset semantics were rechecked against official GitHub documentation on **2026-08-18**.

Before execution after a material delay, re-check commands that mutate GitHub settings or depend on GitHub plan/API behavior.

---

# 54. Final PF-01 principle

> PF-01 does not make ProcureFlow production-grade. It makes the way ProcureFlow will be engineered explicit, executable, reviewable, falsifiable, and honest.
