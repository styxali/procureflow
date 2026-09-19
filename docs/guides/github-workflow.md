# GitHub Workflow Guide

This guide documents the complete, human-owned lifecycle for making changes to ProcureFlow—from issue inception to post-merge verification on `main`.

> **Authority Invariant**: All Git and GitHub operations (`git`, `gh`) are executed exclusively by the human engineer (@styxali). The AI assistant (Antigravity) operates strictly on file editing and non-Git verification commands when approved.

---

## The Issue-to-Merge Lifecycle

```text
1. Sync main
     -> 2. Issue creation / review
          -> 3. Create issue-linked branch
               -> 4. First reviewable commit & push
                    -> 5. Open Draft PR
                         -> 6. AI plan-only pass
                              -> 7. Human plan approval
                                   -> 8. Bounded implementation slices
                                        -> 9. Local verification (repo:check)
                                             -> 10. Human commits & pushes
                                                  -> 11. Adversarial review
                                                       -> 12. Finding triage
                                                            -> 13. Corrective slice
                                                                 -> 14. Mark Ready
                                                                      -> 15. Squash merge
                                                                           -> 16. Post-merge proof on main
                                                                                -> 17. Close issue
```

---

## Step-by-Step Procedure

### 1. Synchronize `main`
Always begin work from a clean, fully synchronized `main` branch:

```bash
git switch main
git fetch origin --prune
git pull --ff-only origin main
git status --short
```

### 2. Issue Creation and Intent
Define the problem, outcome, acceptance criteria, scope, and non-goals in a GitHub Issue before starting implementation:

```bash
gh issue create \
  --title "<type>(<scope>): <summary>" \
  --assignee "@me" \
  --label "<label1>,<label2>" \
  --body-file /path/to/issue-spec.md
```

### 3. Create an Issue-Linked Branch
Create a short-lived branch named after the issue:

```bash
git switch -c <type>/<issue-number>-<short-description>
```

*Examples:*
* `chore/1-repository-governance`
* `feat/5-supplier-registration-command`
* `fix/12-concurrency-version-check`

### 4. Create First Reviewable Slice & Push
Do not write all code before committing. Create the initial failing test, contract schema, baseline evidence, or ADR slice:

```bash
# Verify changes locally
pnpm repo:check

# Inspect diff intentionally
git status --short
git diff

# Stage specific files
git add <file1> <file2>
git diff --cached --stat
git diff --cached

# Commit using Conventional Commits
git commit -m "<type>(<scope>): <summary>"

# Push to origin
git push -u origin HEAD
```

### 5. Open Draft PR Early
Open the pull request immediately as a **Draft**. The PR becomes the evolving record of review, evidence, and design:

```bash
gh pr create \
  --draft \
  --base main \
  --head <branch-name> \
  --title "<type>(<scope>): <summary>" \
  --body "Refs #<issue-number> - Initial draft description."
```

### 6. AI Plan-Only Pass & Human Approval
Before implementation slices begin:
1. Provide the AI assistant with a plan-only prompt.
2. The AI inspects approved files and returns the proposed file plan, authority boundaries, test strategy, and deferred scope.
3. The human reviews the plan and explicitly responds: `APPROVED AS WRITTEN`, `APPROVED WITH CORRECTIONS`, or `REJECTED / REPLAN`.

### 7. Bounded Implementation Slices
For each slice approved in the plan:
1. AI edits approved files within slice boundaries.
2. AI runs approved non-Git verification (e.g. `python3 -m json.tool`, `bash -n`, `pnpm repo:check`).
3. Human inspects the working tree diff:
   ```bash
   git diff
   ```
4. Human stages intentionally, commits, and pushes:
   ```bash
   git add <slice-files>
   git commit -m "<type>(<scope>): <slice-summary>"
   git push
   ```

### 8. Full Local Verification
Run repository-level verification to ensure all invariants pass offline:

```bash
pnpm repo:check
pnpm check
```

### 9. Adversarial Review & Finding Triage
Before marking the PR ready:
1. Prompt the AI assistant to perform an adversarial review against the full branch diff.
2. Record findings in `docs/evidence/PF-XX/review-findings.md`.
3. Human triages every finding in `docs/evidence/PF-XX/finding-resolution.md` as:
   * `ACCEPTED` — Inside current scope; fixed in the corrective slice.
   * `REJECTED WITH REASON` — Invalid or inappropriate; reasoning documented.
   * `DEFERRED WITH LINKED ISSUE` — Valid but out of scope; linked to a new issue.
4. If accepted findings exist, AI implements corrective fixes and human commits:
   ```bash
   git add <fixed-files>
   git commit -m "fix(<scope>): address review findings"
   git push
   ```

### 10. Final PR Self-Review & Ready Gate
1. Inspect the entire PR diff on GitHub:
   ```bash
   gh pr diff
   ```
2. Verify PR description matches the actual implementation.
3. Transition the PR from Draft to Ready:
   ```bash
   gh pr ready
   ```

### 11. Pre-Merge Rebase Check
If `main` has progressed while the branch was open, rebase cleanly onto current `main`:

```bash
git fetch origin --prune
git rebase origin/main
git push --force-with-lease
pnpm repo:check
pnpm check
```

### 12. Squash Merge
Perform the squash merge using the GitHub CLI:

```bash
gh pr merge --squash --delete-branch
```

*Note*: The PR title becomes the single squash commit subject on `main`.

### 13. Post-Merge Proof & Issue Closure
Merged is not done. Verify `main` immediately:

```bash
# Switch to main and pull the new squash commit
git switch main
git fetch origin --prune
git pull --ff-only

# Verify local checks pass on main
pnpm repo:check
pnpm check

# Verify remote branch deletion
git branch -vv
git ls-remote --heads origin <branch-name>
```

Post the verified proof as an official comment to the merged PR and GitHub Issue:

```bash
gh issue comment <issue-number> --body-file /path/to/post-merge-proof.md
```

Only after post-merge proof exists and is linkable:

```bash
gh issue close <issue-number>
```
