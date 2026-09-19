# PF-04 Remote Proof Plan

**Status:** PENDING HUMAN GITHUB EXECUTION
**Issue:** #7
**PR:** #8

The following remote verification gates must be executed by the human maintainer (@styxali) using GitHub and the `gh` CLI. Antigravity does not execute Git/GitHub operations or fabricate remote proof.

---

## 1. Gate 1: Draft Pull Request Run (Zero Runners Allocated)

1. Commit and push current implementation to `ci/7-staged-validation`:
   ```bash
   git add -A && git commit -m "ci(repo): add staged GitHub Actions validation"
   git push origin ci/7-staged-validation
   ```
2. Inspect GitHub Actions run triggered on PR #8 (currently in Draft state):
   - **Expected Result:** The workflow is triggered, but both `Quick Validation` and `Deep Validation` jobs evaluate their `if:` conditions to `false` and are skipped before runner allocation.
   - Zero runner minutes consumed.

---

## 2. Gate 2: Ready Pull Request Run (Quick Validation Only)

1. Mark PR #8 ready for review:
   ```bash
   gh pr ready 8
   ```
2. Inspect GitHub Actions run:
   - **Expected Result:**
     - `Quick Validation`: **PASS** (executes `pnpm ci:quick` on hosted `ubuntu-latest`).
     - `Deep Validation`: **SKIPPED** (not triggered on pull request events).

---

## 3. Gate 3: Merge to `main` (Quick followed by Deep)

1. Squash-merge PR #8 to `main`:
   ```bash
   gh pr merge 8 --squash --delete-branch
   git switch main && git pull --ff-only origin main
   ```
2. Inspect GitHub Actions run on `main`:
   - **Expected Result:**
     - `Quick Validation`: **PASS** (executes on hosted `ubuntu-latest`).
     - `Deep Validation`: **PASS** (executes after Quick succeeds; runs coverage, build, compiled TCP smoke test).

---

## 4. Gate 4: Remote Manual `workflow_dispatch` (Mode: Quick)

1. Trigger manual dispatch with `mode=quick`:
   ```bash
   gh workflow run ci.yml --ref main -f mode=quick
   ```
2. Inspect run:
   - **Expected Result:** `Quick Validation` runs and passes; `Deep Validation` is skipped.

---

## 5. Gate 5: Remote Manual `workflow_dispatch` (Mode: Full)

1. Trigger manual dispatch with `mode=full`:
   ```bash
   gh workflow run ci.yml --ref main -f mode=full
   ```
2. Inspect run:
   - **Expected Result:** `Quick Validation` runs and passes, followed by `Deep Validation` which runs and passes.

---

## 6. Post-Merge Issue Closure

After Gates 1-5 pass cleanly:
```bash
gh issue close 7 --comment "PF-04 completed via PR #8. All staged CI gates (Draft, Ready, Main, Manual Quick, Manual Full) verified remotely on GitHub-hosted runners."
```
