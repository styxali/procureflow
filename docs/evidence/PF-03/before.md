# PF-03 Starting State

Captured: Sat Sep 19 18:03:00 +01 2026

## 1. Runtime Environment
* **Node.js**: `v24.18.0` (matches `.nvmrc` and `package.json` engines constraint `">=24.18.0 <25"`)
* **pnpm**: `11.15.1` (pinned via `packageManager` in root `package.json`)

## 2. Package Manifest & Engine Contract
* `private`: `true`
* `name`: `procureflow`
* `version`: `0.0.0`
* `engines.node`: `">=24.18.0 <25"`
* `packageManager`: `pnpm@11.15.1+sha512.81350b07e53c9538a02f1f2303b4290fa2d7be04e56e2a970c4cc4b417dc761de196edabd49d55c7dc9580db81007c44143e4e3d7e462b3000d23c255122d065`

### Root Quality Scripts (Non-Recursive)
```json
{
  "clean": "bash -c 'shopt -s nullglob; rm -rf dist coverage packages/*/dist packages/*/coverage packages/*/.tsbuildinfo* .tsbuildinfo*'",
  "format": "prettier --write .",
  "format:check": "prettier --check .",
  "lint": "eslint .",
  "typecheck": "tsc --build --noEmit",
  "test": "jest",
  "test:coverage": "jest --coverage",
  "build": "tsc --build tsconfig.build.json",
  "repo:check": "bash scripts/repository/verify.sh",
  "check": "pnpm run repo:check && pnpm run format:check && pnpm run lint && pnpm run typecheck && pnpm run test:coverage && pnpm run build"
}
```

## 3. Workspace State
* **pnpm-workspace.yaml**:
  * `apps/*`
  * `packages/*`
* **Packages**: `packages/config` (`@procureflow/config`) buildable and tested with 100% coverage.
* **Applications**: `apps/` directory exists with a placeholder README, but no applications exist yet.

## 4. PF-02 Local Gate Baseline
* `pnpm check` passes with exit code 0.
* `bash scripts/repository/verify.sh` passes with exit code 0.
* 100% test coverage enforced on `@procureflow/config`.

## 5. Platform Limitations
* No remote GitHub Actions CI pipeline exists yet (deferred to PF-04).
* Self-hosted Azure runner is powered off and inactive.
* GitHub branch protection rulesets API returns HTTP 403 on this private repository account tier; ruleset remains `POLICY-ONLY`.
* No HTTP process, NestJS, Express, Supertest, or smoke runner exists yet.
