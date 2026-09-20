# ADR-0001: Adopt Trunk-Based Development and Squash Merge Integration

* **Status:** Accepted
* **Date:** 2026-09-19
* **Decision owner:** Ali (@styxali)
* **Technical Scope:** Repository branching, integration, merge strategy, and governance authority

---

## Context

ProcureFlow is an event-driven B2B procurement platform developed as a senior backend engineering portfolio project. The repository is built incrementally in public view, demonstrating software delivery rigor across database concurrency, messaging, observability, security, and enterprise software architecture.

To achieve this, the project requires an integration and version control strategy that guarantees:
1. High traceability and linear, bisectable commit history on the primary branch.
2. Reviewable, bounded changes where intent, design decisions, and verification evidence are permanently preserved.
3. Rapid integration to prevent merge drift and long-lived divergence.
4. Compatibility with strict execution boundaries where the maintainer maintains sole authority over Git history while automated tasks operate within bounded implementation slices.
5. Honesty regarding the current solo-maintainer phase, without fabricating independent approvals or artificial team structures.

---

## Decision

We adopt **Trunk-Based Development** with **Pull Request Integration** and **Squash Merges**:

1. **`main` as Authoritative Trunk**:
   * `main` is the sole authoritative, integrated, and always-releasable branch.
   * Direct pushes to `main` are outside the normal development workflow. All changes reach `main` through reviewed pull requests.

2. **Short-Lived Feature Branches**:
   * All work takes place on short-lived branches linked to a single GitHub issue:
     * `feat/<issue>-<description>`
     * `fix/<issue>-<description>`
     * `test/<issue>-<description>`
     * `docs/<issue>-<description>`
     * `chore/<issue>-<description>`
   * Branches exist only for the lifecycle of the PR and are deleted immediately upon merge.

3. **Early Draft Pull Requests**:
   * A Draft PR is opened early—as soon as the first meaningful contract, test, or baseline evidence commit is pushed.
   * The PR serves as the living engineering record across planning, implementation slices, counter-verification, and risk and failure-mode review.

4. **Squash Merge as the Sole Integration Method**:
   * Every PR is merged to `main` using **squash merge** (`gh pr merge --squash --delete-branch`).
   * Merge commits are disabled in repository settings to prevent tangled history graphs.
   * Rebase merges via GitHub are disabled to ensure every PR on `main` is represented by exactly one atomic, bisectable commit.
   * The PR title must follow Conventional Commits and serves as the squash commit subject on `main`.

5. **Branch Commits vs. Trunk History**:
   * On the feature branch, individual commits are encouraged for learning, exploratory slices, and review increments.
   * On `main`, the single squash commit represents the integrated architectural decision, linked to the PR and issue evidence.

6. **Maintainer Authority and Solo-Maintainer Policy**:
   * The maintainer (@styxali) exclusively executes `git` and `gh` operations (staging, committing, pushing, PR creation, and merging).
   * In the current solo-maintainer phase, required independent approvals are set to 0 in repository policy. Verification rigor is enforced via local fail-closed verification, counter-verification, and risk and failure-mode review.

---

## Alternatives Considered

### 1. Git Flow (Develop, Release, Hotfix, and Feature Branches)
* **Evaluated**: Maintaining long-lived `develop` and `release` branches alongside `main`.
* **Rejected**: Git Flow introduces unnecessary synchronization overhead, delayed integration feedback, and complex merge rituals that conflict with modern continuous integration and rigorous delivery discipline.

### 2. Merge Commits (`--no-ff` Merge Commits on `main`)
* **Evaluated**: Preserving every individual feature-branch commit on `main` via merge commits.
* **Rejected**: Preserves noisy intermediate WIP commits, syntax fixes, and exploratory steps on trunk. Makes `git bisect` and automated rollbacks significantly harder.

### 3. Rebase Merge through GitHub
* **Evaluated**: Replaying branch commits onto trunk without a merge commit.
* **Rejected**: Retains every micro-commit on `main`, making the root history noisy and diluting the high-level PR architectural decision.

### 4. Direct-to-Main Development
* **Evaluated**: Committing directly to `main` without pull requests.
* **Rejected**: Eliminates the review surface, prevents early draft documentation, and bypasses the structured risk and failure-mode review and evidence collection required for this portfolio.

---

## Consequences

### Positive
* **Linear History**: Trunk history remains clean, chronological, and trivially bisectable with `git bisect`.
* **Atomic Decisions**: Each commit on `main` represents one complete, tested engineering decision that links directly back to its PR and evidence directory.
* **No Branch Drift**: Deleting head branches upon merge prevents branch accumulation.
* **Audit Trail**: Detailed review conversations, counter-verification notes, and review findings remain durably stored in the GitHub PR and issue record.

### Trade-offs & Mitigations
* **Loss of Intermediate Branch Commits on Trunk**:
  * *Mitigation*: The PR discussion, branch commits, and `docs/evidence/` directory permanently record intermediate slices and rationale.
* **Solo-Maintainer Responsibility**:
  * *Mitigation*: Without peer approvals, the maintainer must enforce self-review discipline, run automated offline verification, and conduct structured risk and failure-mode review passes before merging.

---

## Reconsideration Triggers

This policy will be formally re-evaluated if:
1. The project transitions from a solo-maintainer model to a multi-contributor team requiring mandatory peer code review and branch protection rule counts > 0.
2. Long-term production maintenance requires maintaining release branches for multiple supported major versions.
