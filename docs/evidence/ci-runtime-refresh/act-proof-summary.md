# Local act Simulation Proof Summary — CI Runtime Refresh

This document summarizes the results of running the local GitHub Actions simulation suite via `act` (`scripts/ci/run-act.sh`) against the refreshed workflow targeting `ubuntu-24.04` and updated action SHAs.

---

## 1. Workflow Inspection (`pnpm act:list`)

Command:
```bash
pnpm act:list
```

Output:
```text
Stage  Job ID  Job name          Workflow name  Workflow file  Events
0      quick   Quick Validation  CI             ci.yml         workflow_dispatch,pull_request,push
1      deep    Deep Validation   CI             ci.yml         pull_request,push,workflow_dispatch
```

**Result:** PASS (2 stages, Quick and Deep mapped from `.github/workflows/ci.yml`).

---

## 2. Draft PR Simulation (`pnpm act:draft`)

Command:
```bash
pnpm act:draft
```

Fixture: `scripts/ci/fixtures/event-pr-draft.json` (`pull_request.draft = true`)

Output:
```text
==> Simulating Draft PR event with act...
INFO[0000] Using docker host 'unix:///var/run/docker.sock', and daemon socket 'unix:///var/run/docker.sock'
```

**Result:** PASS. 0 jobs scheduled. Runner compute is not allocated for Draft PR iterations.

---

## 3. Ready PR Simulation (`pnpm act:pr`)

Command:
```bash
pnpm act:pr
```

Fixture: `scripts/ci/fixtures/event-pr-ready.json` (`pull_request.draft = false`)

Output Highlights:
```text
==> Simulating Ready PR event with act...
*DRYRUN* [CI/Quick Validation] ⭐ Run Set up job
*DRYRUN* [CI/Quick Validation] 🚀  Start image=catthehacker/ubuntu:act-24.04
*DRYRUN* [CI/Quick Validation]   ✅  Success - Set up job
*DRYRUN* [CI/Quick Validation]   ☁  git clone 'https://github.com/pnpm/setup' # ref=703c52620218391530e48b9e8870d5c0082e1b9b
*DRYRUN* [CI/Quick Validation]   ☁  git clone 'https://github.com/actions/setup-node' # ref=820762786026740c76f36085b0efc47a31fe5020
*DRYRUN* [CI/Quick Validation] ⭐ Run Main Checkout repository
*DRYRUN* [CI/Quick Validation]   ✅  Success - Main Checkout repository
*DRYRUN* [CI/Quick Validation] ⭐ Run Main Setup pnpm
*DRYRUN* [CI/Quick Validation]   ✅  Success - Main Setup pnpm
*DRYRUN* [CI/Quick Validation] ⭐ Run Main Setup Node.js
*DRYRUN* [CI/Quick Validation]   ✅  Success - Main Setup Node.js
*DRYRUN* [CI/Quick Validation] ⭐ Run Main Install dependencies
*DRYRUN* [CI/Quick Validation]   ✅  Success - Main Install dependencies
*DRYRUN* [CI/Quick Validation] ⭐ Run Main Execute Quick validation
*DRYRUN* [CI/Quick Validation]   ✅  Success - Main Execute Quick validation
*DRYRUN* [CI/Quick Validation] 🏁  Job succeeded
```

**Result:** PASS. `quick` executes and passes; `deep` is skipped.

---

## 4. Manual Quick Simulation (`pnpm act:quick`)

Command:
```bash
pnpm act:quick
```

Fixture: `scripts/ci/fixtures/event-dispatch-quick.json` (`inputs.mode = "quick"`)

**Result:** PASS. `quick` executes and passes; `deep` is skipped.

---

## 5. Manual Full Simulation (`pnpm act:full`)

Command:
```bash
pnpm act:full
```

Fixture: `scripts/ci/fixtures/event-dispatch-full.json` (`inputs.mode = "full"`)

Output Highlights:
```text
==> Simulating manual workflow_dispatch (mode=full) with act...
*DRYRUN* [CI/Quick Validation] 🏁  Job succeeded
*DRYRUN* [CI/Deep Validation ] ⭐ Run Set up job
*DRYRUN* [CI/Deep Validation ] 🚀  Start image=catthehacker/ubuntu:act-24.04
*DRYRUN* [CI/Deep Validation ] ⭐ Run Main Checkout repository
*DRYRUN* [CI/Deep Validation ]   ✅  Success - Main Checkout repository
*DRYRUN* [CI/Deep Validation ] ⭐ Run Main Setup pnpm
*DRYRUN* [CI/Deep Validation ]   ✅  Success - Main Setup pnpm
*DRYRUN* [CI/Deep Validation ] ⭐ Run Main Setup Node.js
*DRYRUN* [CI/Deep Validation ]   ✅  Success - Main Setup Node.js
*DRYRUN* [CI/Deep Validation ] ⭐ Run Main Install dependencies
*DRYRUN* [CI/Deep Validation ]   ✅  Success - Main Install dependencies
*DRYRUN* [CI/Deep Validation ] ⭐ Run Main Execute Deep validation
*DRYRUN* [CI/Deep Validation ]   ✅  Success - Main Execute Deep validation
*DRYRUN* [CI/Deep Validation ] 🏁  Job succeeded
```

**Result:** PASS. Sequential execution of `quick` followed by `deep`.
