# Remote Proof Plan — CI Runtime Refresh

## Objective
Independently verify on GitHub-hosted infrastructure that the refreshed GitHub Actions workflow runs on `ubuntu-24.04`, eliminates Node.js 20 action runtime deprecation warnings, and strictly preserves staged CI execution semantics.

---

## 1. Prerequisites (Maintainer Gate)

The repository maintainer exclusively executes all Git/GitHub operations:
1. Review the branch changes:
   ```bash
   git status
   git diff
   ```
2. Commit and push:
   ```bash
   git add .
   git commit -m "chore(ci): refresh action runtimes and pin ubuntu-24.04 runner"
   git push origin ci/11-refresh-action-runtimes
   ```

---

## 2. Remote Hosted Verification Steps

### Step A: Draft PR Verification (PR #12)
1. Confirm PR #12 remains in Draft state.
2. Verify GitHub Actions workflow allocates **0 runner minutes** (both `quick` and `deep` skipped).

### Step B: Ready PR Verification
1. Mark PR #12 ready for review:
   ```bash
   gh pr ready 12
   ```
2. Watch PR checks:
   ```bash
   gh pr checks 12 --watch
   ```
3. Expected remote result:
   - `Quick Validation`: **PASS** (executes on `ubuntu-24.04`).
   - `Deep Validation`: **SKIPPED** (0 runners allocated).
   - Log inspection: Verify that Node.js 20 action-runtime deprecation warnings are absent and GHSA-qrv3-253h-g69c audit finding is absent from pnpm setup step.

### Step C: Post-Merge Verification on `main`
1. Squash-merge PR #12:
   ```bash
   gh pr merge 12 --squash --delete-branch
   ```
2. Switch and pull `main`:
   ```bash
   git switch main && git pull --ff-only origin main
   ```
3. Watch push CI on `main`:
   ```bash
   gh run watch <main_run_id> --exit-status
   ```
4. Expected remote result:
   - `Quick Validation`: **PASS** on `ubuntu-24.04`.
   - `Deep Validation`: **PASS** sequentially on `ubuntu-24.04`.
   - Log inspection: Confirm zero Node.js 20 action-runtime warnings and zero GHSA-qrv3-253h-g69c advisory occurrences.
5. Post-merge local check:
   ```bash
   nvm use 24.18.0
   pnpm install --frozen-lockfile
   pnpm check
   ```
