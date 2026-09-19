# PF-04 Initial State Assessment

Captured: Sat Sep 19 18:55:00 +01 2026

## 1. Runtime and Tooling Versions
- **Node.js**: `v24.18.0` (matches `.nvmrc` and `package.json` engines `"node": ">=24.18.0 <25"`).
- **pnpm**: `11.15.1` (matches `packageManager` specification in `package.json`).
- **TypeScript**: `5.9.3` (exact-pinned).
- **act**: `act version 0.2.89` (installed at `/opt/homebrew/bin/act`).
- **Docker**: `Docker version 29.2.0, build 0b9d198` (daemon active and responsive at `/usr/local/bin/docker`).

## 2. Root Package Scripts
```json
{
  "clean": "bash -c 'shopt -s nullglob; rm -rf dist coverage packages/*/dist packages/*/coverage apps/*/dist apps/*/coverage packages/*/.tsbuildinfo* apps/*/.tsbuildinfo* .tsbuildinfo*'",
  "format": "prettier --write .",
  "format:check": "prettier --check .",
  "lint": "eslint .",
  "typecheck": "tsc --build --noEmit",
  "test": "jest",
  "test:coverage": "jest --coverage",
  "test:smoke:api": "node scripts/api/smoke-compiled.mjs",
  "build": "tsc --build tsconfig.build.json",
  "repo:check": "bash scripts/repository/verify.sh",
  "check": "pnpm run repo:check && pnpm run format:check && pnpm run lint && pnpm run typecheck && pnpm run test:coverage && pnpm run build && pnpm run test:smoke:api"
}
```

## 3. Baseline Verification Status
- `pnpm check`: PASS (Exit code 0).
  - `repo:check`: Clean verification of PF-01, PF-02, and PF-03 invariants.
  - `format:check`: Prettier verified.
  - `lint`: ESLint passed with zero warnings.
  - `typecheck`: TypeScript composite project typecheck passed with zero errors.
  - `test:coverage`: 9 tests passing across 2 projects (`@procureflow/config` and `@procureflow/api`), 100% coverage on declared primitives.
  - `build`: Clean emission of JavaScript and `.d.ts` declaration maps to `dist/`.
  - `test:smoke:api`: Compiled JS process smoke passed (loopback TCP, HTTP 200 JSON contract, bounded `SIGTERM` shutdown, socket release, non-zero bootstrap failure drill).

## 4. Current Workflow State
- Existing files:
  - `.github/workflows/azure-runner-smoke.yml` (pre-governance historical manual workflow)
  - `.github/workflows/self-hosted-direct-test.yml` (pre-governance historical manual workflow)
- Status: No automated CI workflow exists on pull requests or pushes. `.github/workflows/ci.yml` is absent.
- Self-Hosted Runner Status: Azure VM is stopped and powered off. No self-hosted runners are active or registered.

## 5. Objectives for PF-04
1. Define repository-owned CI commands: `pnpm ci:quick`, `pnpm ci:deep`, `pnpm ci:full`.
2. Implement authoritative staged workflow `.github/workflows/ci.yml` (GitHub-hosted Linux runners, immutable 40-hex action pins, least-privilege `contents: read`, no secrets, no `pull_request_target`, concurrency cancellation).
3. Stage execution: Draft PR = skip all runner jobs; Ready PR = Quick; main push = Quick then Deep; manual quick = Quick; manual full = Quick then Deep.
4. Establish local `act` testing suite with fixtures and root scripts.
5. Record ADR-0004 and CI developer guide.
6. Extend repository verifier with fail-closed checks.
