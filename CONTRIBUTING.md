# Contributing to ProcureFlow

Thank you for your interest in ProcureFlow.

ProcureFlow is a staff-level backend engineering portfolio project developed incrementally in public repository history. Every change—whether documentation, infrastructure, or code—follows a disciplined, reproducible engineering protocol.

---

## 1. Governing Protocol

All repository work is governed by:

* **[Engineering Game](docs/workflows/00-procureflow-engineering-game.md)** — The governing delivery protocol, authority model, and technical direction.
* **[GitHub Workflow Guide](docs/guides/github-workflow.md)** — The step-by-step developer and Git/GitHub command lifecycle.
* **[ADR-0001](docs/adr/0001-adopt-trunk-based-development.md)** — Architecture decision adopting trunk-based development and squash merges.

Contributors and AI assistants must adhere to these documents.

---

## 2. Authority and Ownership Boundaries

ProcureFlow operates under an asymmetric human-AI authority contract:

### Human Owner (Ali / @styxali)
The human owner controls all repository history and final engineering decisions:
* Exclusively executes `git`, `gh`, and `hub` commands.
* Manages `.git/`, branches, staging, commits, pushes, and merges.
* Controls pull request lifecycle transitions (Draft to Ready).
* Triages and decides on review findings (`ACCEPTED`, `REJECTED WITH REASON`, `DEFERRED WITH LINKED ISSUE`).
* Configures repository settings and releases.

### AI Assistant (Antigravity)
When explicitly instructed, the AI assistant may:
* Inspect approved files and explain architecture.
* Produce implementation plans and test strategies.
* Implement approved, bounded slices in authorized files.
* Run approved offline, non-Git verification checks.
* Perform counter-verification and adversarial reviews.
* Implement accepted findings only.

### AI Restrictions
The AI assistant must **never**:
* Execute `git`, `gh`, `hub`, or manipulate `.git` (directly or indirectly via scripts).
* Create, delete, or rename branches.
* Stage files, commit, push, or open/merge pull requests.
* Modify repository settings.
* Fabricate test results, benchmark data, or evidence.
* Silently broaden scope beyond the approved slice.

---

## 3. Contribution Lifecycle

Every change follows an issue-driven, trunk-based workflow:

```text
Synchronize main
  -> Issue creation / verification
  -> Short-lived issue-linked branch
  -> First reviewable slice (contract / test / evidence)
  -> Human commit & push
  -> Open Draft PR early
  -> Plan-only review
  -> Human approval
  -> Bounded implementation slices
  -> Local verification
  -> Counter-verification
  -> Intentional human commits & pushes
  -> Full local verification
  -> Adversarial review
  -> Finding triage (ACCEPTED / REJECTED / DEFERRED)
  -> Corrective slice (accepted findings only)
  -> Ready for Review
  -> Pre-merge rebase check
  -> Squash merge
  -> Post-merge verification on main
  -> Close issue with linkable proof
```

### Branch Naming Conventions
Branches are short-lived implementation spaces linked to a GitHub issue:
* `feat/<issue>-<short-description>` — New capabilities or features.
* `fix/<issue>-<short-description>` — Bug fixes or defect corrections.
* `test/<issue>-<short-description>` — Test additions or test infrastructure.
* `docs/<issue>-<short-description>` — Documentation or workflow updates.
* `chore/<issue>-<short-description>` — Governance, maintenance, or tooling.
* `refactor/<issue>-<short-description>` — Code restructuring without functional change.
* `perf/<issue>-<short-description>` — Performance improvements backed by benchmarks.

### Commit Discipline
Commit messages must follow the Conventional Commits specification with explicit scopes:
* `feat(scope): add supplier registration command`
* `test(scope): reproduce concurrent aggregate version race`
* `docs(repo): define contribution and review governance`
* `chore(repo): automate GitHub governance settings`

Stage files intentionally. Never use `git add .` or commit unstaged clutter.

---

## 4. Pull Request Standards

* **Draft PR Early**: Open the pull request as a **Draft** as soon as the first meaningful commit (test, contract, baseline evidence, or workflow) is pushed. The Draft PR serves as the living engineering record.
* **Canonical Template**: Every pull request must use [.github/pull_request_template.md](.github/pull_request_template.md). Complete all applicable sections (problem, outcome, scope, authority, contracts, failure modes, security, observability, tests, evidence, AI record, and limitations).
* **Truthful Scope**: Do not claim capabilities that do not exist. Clearly distinguish implemented behavior from planned roadmap direction.
* **Solo-Maintainer Review Model**: In the current solo-maintainer phase, zero required approvals are configured in repository settings. Rigor is maintained through strict self-review, counter-verification, and adversarial review.
* **Squash Merge**: All pull requests are integrated into `main` using **squash merge**. The PR title becomes the squash commit subject on `main`.
* **Issue Linkage**: Use `Refs #<issue>` in the PR body. Do not auto-close issues upon merge; issues are closed only after post-merge verification succeeds on `main`.

---

## 5. Testing and Verification Philosophy

* **Fail-Closed Verification**: Local verification commands (such as `pnpm repo:check` and `pnpm check`) must fail closed on missing or corrupted contracts.
* **Real Infrastructure for Real Claims**: Claims involving PostgreSQL constraints, Row-Level Security, locking, or RabbitMQ messaging must be proven against real services (e.g., Testcontainers in later phases), never against SQLite or naive in-memory mocks.
* **Counter-Verification**: Implementation slices must be subjected to counter-verification to actively search for bypasses, race conditions, negative input failures, and metadata leaks.
* **Adversarial Review**: Before a PR is marked Ready, it must undergo adversarial review. Every finding is triaged explicitly into `ACCEPTED`, `REJECTED WITH REASON`, or `DEFERRED WITH LINKED ISSUE`. No finding disappears silently.

---

## 6. Security and Evidence Invariants

* **No Secrets**: Never commit `.env` files, API keys, credentials, or private certificates.
* **Factual Evidence**: All evidence committed to `docs/evidence/` must be generated from real execution logs. Synthetic, benchmark, or local data must be labeled honestly.
* **CI Authority**: GitHub-hosted Actions will serve as the default remote CI authority. Self-hosted runners are deferred and require an explicit demonstrated need.
