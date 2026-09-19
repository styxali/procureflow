# PF-02 Starting State

Captured: Sat Sep 19 17:25:00 +01 2026

## 1. Runtime Environment
* **Node.js**: `v24.18.0` (aligned with `.nvmrc` and `package.json` engines constraint `">=24.18.0 <25"`)
* **pnpm**: `11.15.1` (pinned via `packageManager` in `package.json`)

## 2. Package Manifest & Engine Contract
* `private`: `true`
* `name`: `procureflow`
* `version`: `0.0.0`
* `engines.node`: `">=24.18.0 <25"`
* `packageManager`: `pnpm@11.15.1+sha512.81350b07e53c9538a02f1f2303b4290fa2d7be04e56e2a970c4cc4b417dc761de196edabd49d55c7dc9580db81007c44143e4e3d7e462b3000d23c255122d065`

### Existing Root Scripts
```json
{
  "repo:check": "bash scripts/repository/verify.sh",
  "check": "pnpm run repo:check && pnpm run check:workspace",
  "check:workspace": "pnpm --recursive --if-present run check",
  "test": "pnpm --recursive --if-present run test",
  "typecheck": "pnpm --recursive --if-present run typecheck",
  "lint": "pnpm --recursive --if-present run lint",
  "format:check": "pnpm --recursive --if-present run format:check"
}
```

## 3. Workspace Configuration
* **File**: `pnpm-workspace.yaml`
```yaml
packages:
  - apps/*
  - packages/*
```
* **Status**: Scaffolding directories `apps/` and `packages/` exist with boundary READMEs, but no executable packages or manifests exist yet.

## 4. PF-01 Verifier Baseline
```text
$ bash scripts/repository/verify.sh
=================================================================
ProcureFlow Repository Governance Verification (PF-01)
Target Root: /Users/dev/Desktop/Ali/Projects/procureflow
=================================================================

--> 1. Checking required PF-01 governance files...
[PASS] Required file exists: CONTRIBUTING.md
[PASS] Required file exists: .github/CODEOWNERS
[PASS] Required file exists: .github/pull_request_template.md
[PASS] Required file exists: .github/rulesets/main.json
[PASS] Required file exists: docs/adr/0001-adopt-trunk-based-development.md
[PASS] Required file exists: docs/guides/github-workflow.md
[PASS] Required file exists: docs/workflows/00-procureflow-engineering-game.md
[PASS] Required file exists: docs/workflows/PF-01-repository-governance.md
[PASS] Required file exists: scripts/github/apply-repository-governance.sh
[PASS] Required file exists: scripts/repository/verify.sh

--> 2. Verifying executable permissions on scripts...
[PASS] Script is executable (+x): scripts/github/apply-repository-governance.sh
[PASS] Script is executable (+x): scripts/repository/verify.sh

--> 3. Checking shell syntax with bash -n...
[PASS] Shell syntax clean: scripts/github/apply-repository-governance.sh
[PASS] Shell syntax clean: scripts/repository/verify.sh

--> 4. Parsing and validating JSON files...
[PASS] JSON syntax valid: package.json
[PASS] JSON syntax valid: .github/rulesets/main.json

--> 5. Checking package and workspace invariants...
[PASS] package.json and pnpm-workspace.yaml invariants satisfied.

--> 6. Checking governance text contracts...
[PASS] Governance text contracts satisfied.

--> 7. Performing filesystem-level suspicious-file scan...
[PASS] Suspicious-file scan clean (no accidental .env or secret key files).

=================================================================
[PASS] All repository governance verification checks passed.
=================================================================
```

## 5. Current Platform Limitations
* Repository is private; branch protection rulesets are `POLICY-ONLY` (HTTP 403 on rulesets REST API under current account plan).
* Four supported repository merge settings are active on GitHub (`squashMergeAllowed: true`, `mergeCommitAllowed: false`, `rebaseMergeAllowed: false`, `deleteBranchOnMerge: true`).
* No CI pipeline exists (deferred to PF-04).
* No runners registered; Azure VM powered off; historical pre-governance workflow files remain untouched.
* No application, database, messaging, or AI code exists.
