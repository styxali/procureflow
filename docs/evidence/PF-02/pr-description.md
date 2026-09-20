## Problem / Context

ProcureFlow previously had repository governance and merge settings established (PF-01) but lacked a shared TypeScript compiler, linter, formatter, test runner, or executable workspace package.

Refs #3

## Outcome

Establishes the shared TypeScript quality, linting, formatting, and Jest testing contract across the ProcureFlow monorepo, and validates the toolchain through the complete RED/GREEN/REFACTOR implementation of the `@procureflow/config` workspace package.

## Scope

### Included
- Root exact-pinned toolchain: TypeScript 5.9.3, Jest 30.5.2, @swc/core 1.16.2, @swc/jest 0.2.39, ESLint 9.39.5 (flat config), typescript-eslint 8.70.0, Prettier 3.9.8.
- Shared compiler configuration (`tsconfig.base.json`, root `tsconfig.json`, `tsconfig.build.json`).
- Jest 30 multi-project runner with `@swc/jest` transformation and native V8 coverage (`jest.base.cjs`, root `jest.config.cjs`).
- ESLint flat configuration (`eslint.config.mjs`) with type-aware checking and `jest/no-focused-tests`.
- Prettier configuration (`.prettierrc.json`, `.prettierignore`).
- First executable workspace package: `@procureflow/config` with build scripts, type declarations, and dist exports.
- First TDD cycle for `readRequiredEnvironmentVariable` and `MissingEnvironmentVariableError`.
- ADR-0002 (`docs/adr/0002-use-jest-with-swc.md`).
- Extended repository verifier (`scripts/repository/verify.sh`).
- Negative probes for TypeScript strictness and ESLint focused-test rejection.
- Risk and failure-mode review and finding resolution evidence under `docs/evidence/PF-02/`.

### Explicitly Excluded
- No application frameworks (NestJS, Next.js).
- No databases or ORMs (PostgreSQL, Prisma, Testcontainers).
- No message brokers or background workers (RabbitMQ, Redis, BullMQ).
- No Docker container topology.
- No GitHub Actions CI pipelines (deferred to PF-04).
- No Azure runner operations.
- No telemetry, cloud deployments, or AI runtime code.

## Authority and Invariants

- **Static Correctness**: TypeScript owns semantic type correctness via `tsc --build --noEmit`.
- **Runtime Execution**: Jest owns test execution.
- **Transformation**: SWC is transformation plumbing only; it deliberately strips types without semantic validation.
- **Formatting**: Prettier owns code formatting exclusively.
- **Security Invariant**: Missing environment variable errors never disclose actual environment values.
- **Git Authority**: The maintainer (@styxali) exclusively executes Git/GitHub commands; automated scripts execute zero Git commands.

## Architecture and Design

- **Decoupled Speed & Safety**: Fast Rust-based `@swc/jest` transformation runs unit tests in <200ms. Semantic type safety is decoupled into an independent, non-optional `tsc --build --noEmit` quality gate.
- **Monorepo Package Isolation**: Shared compiler and test defaults are centralized in base configs (`tsconfig.base.json`, `jest.base.cjs`) and extended by packages (`packages/config`).
- **Clean Emission**: Production build (`tsc --build tsconfig.build.json`) outputs clean JavaScript and declaration files to `dist/` without test files or test declarations.

## Contracts

- **HTTP**: N/A
- **Database**: N/A
- **Events / Messages**: N/A
- **Schemas / Versions**: Package manifest schemas conform to pnpm workspace protocol.
- **Configuration**:
  - `readRequiredEnvironmentVariable(name: string, environment?: Record<string, string | undefined>): string`
  - `MissingEnvironmentVariableError extends Error` (exposes `variableName: string`)

## Failure Modes

- **Missing Environment Variable**: Throws `MissingEnvironmentVariableError` containing the variable name.
- **Empty or Whitespace Value**: Treated identically to missing; throws `MissingEnvironmentVariableError`.
- **Unchecked Index Access**: TypeScript rejects unguarded array/dictionary lookups at compile time (`noUncheckedIndexedAccess: true`).
- **Excess Optional Properties**: TypeScript rejects assigning `undefined` to optional properties unless explicitly in the type union (`exactOptionalPropertyTypes: true`).

## Security and Tenant Isolation

- **Secrets Handling**: All tests utilize synthetic dictionaries; no `.env` files or credentials exist in the workspace.
- **Non-Leak Guarantee**: `MissingEnvironmentVariableError` message only states that the named variable is missing or empty; the raw value is never concatenated or exposed.
- **Negative Security Test**: Unit test explicitly verifies that raw whitespace and string values are never present in error messages or error properties.

## Test and Verification Evidence

### Local / Unit Tests
- `packages/config/src/environment.spec.ts` (7 tests covering non-empty values, missing keys, empty strings, whitespace-only values, isolation from `process.env`, `MissingEnvironmentVariableError` class inheritance, and non-leak contract).
- 100% statement, branch, function, and line coverage achieved on `@procureflow/config`.

### TDD RED / GREEN / REFACTOR Evidence
- **Phase 1 RED**: Missing implementation caught by `tsc` (TS2355) and Jest (5 failing tests). Output captured in `docs/evidence/PF-02/red-typecheck-output.txt` and `docs/evidence/PF-02/red-test-output.txt`.
- **Phase 2 GREEN**: Minimal implementation passed all initial tests. Output captured in `docs/evidence/PF-02/green-test-output.txt`.
- **Phase 3 REFACTOR RED**: Specification of `MissingEnvironmentVariableError` caught by `tsc` (TS2305) and Jest (2 failing tests). Output captured in `docs/evidence/PF-02/refactor-red-typecheck-output.txt` and `docs/evidence/PF-02/refactor-red-test-output.txt`.
- **Phase 4 REFACTOR GREEN**: Typed error implemented; all 7 tests passing. Output captured in `docs/evidence/PF-02/refactor-green-test-output.txt` and `docs/evidence/PF-02/coverage-output.txt`.

### Negative Probes
- **TypeScript Strictness Probe**: Proved compile failures for `noUncheckedIndexedAccess` (TS2322) and `exactOptionalPropertyTypes` (TS2375). Output captured in `docs/evidence/PF-02/negative-typescript-output.txt`.
- **ESLint Focused-Test Probe**: Proved lint failure for `it.only` via `jest/no-focused-tests`. Output captured in `docs/evidence/PF-02/negative-eslint-output.txt`.
- Both temporary probe files were completely removed from the workspace afterward.

### Full Local Verification Suite
Executed sequentially and cleanly via `pnpm check`:
1. `pnpm clean` (exit 0)
2. `pnpm install --frozen-lockfile` (exit 0)
3. `pnpm format:check` (exit 0)
4. `pnpm lint` (exit 0)
5. `pnpm typecheck` (exit 0)
6. `pnpm test` (exit 0)
7. `pnpm test:coverage` (exit 0, 100% coverage)
8. `pnpm build` (exit 0)
9. `pnpm repo:check` (exit 0)
10. `pnpm check` (exit 0)

Factual outputs captured in `docs/evidence/PF-02/full-verification-output.txt` and `docs/evidence/PF-02/build-output.txt`.

## Engineering Review and Verification Record

- **Planning**: Outlined in `docs/evidence/PF-02/implementation-notes.md`.
- **Maintainer Authority**: Maintainer bootstrapped issue #3, branch `build/3-typescript-jest-baseline`, and draft PR #4. Zero unauthorized Git/GitHub commands were executed.
- **Counter-Verification & Negative Testing**: Strictness and focused-test probes executed and recorded prior to removal.
- **Risk and Failure-Mode Review**: 18-point review checklist recorded in `docs/evidence/PF-02/review-findings.md`.
- **Finding Triage & Resolution**: 4 real findings (PF02-REV-001 through PF02-REV-004) triaged as ACCEPTED and fully resolved in `docs/evidence/PF-02/finding-resolution.md`.

## Review Findings and Resolution

- **PF02-REV-001 (HIGH)**: TypeScript 7.0 was incompatible with `typescript-eslint@8.70.0`. -> ACCEPTED, exact-pinned `typescript@5.9.3`.
- **PF02-REV-002 (MEDIUM)**: Jest failed to resolve relative `.js` imports under NodeNext. -> ACCEPTED, configured `moduleNameMapper` in `jest.base.cjs`.
- **PF02-REV-003 (LOW)**: Project-level coverage options caused Jest validation warnings. -> ACCEPTED, centralized in root `jest.config.cjs`.
- **PF02-REV-004 (LOW)**: Assertions inside `try/catch` triggered `jest/no-conditional-expect`. -> ACCEPTED, restructured error assertion unconditionally.

## Limitations and Deferred Work

- **Remote CI Does Not Exist**: GitHub Actions CI is not implemented in this PR; it is scheduled for **PF-04**. The absence of remote checks must not be described as "CI passing."
- **Private Repository Rulesets**: GitHub rulesets remain `POLICY-ONLY` due to account tier restrictions.
- **Coverage Scope**: 100% coverage is enforced strictly for the foundational `@procureflow/config` primitive, not application domains.

## Reviewer Focus

1. Verify that devDependencies in `package.json` are exact-pinned without range characters (`^`, `~`, `*`).
2. Verify that `pnpm check` is 100% non-recursive.
3. Verify that `MissingEnvironmentVariableError` never exposes the environment variable value.
4. Verify that `tsc --build --noEmit` and `jest` operate as independent gates.

## Post-Merge Verification

After squash-merging to `main`:
1. Checkout `main` and pull latest commit.
2. Run `pnpm clean && pnpm install --frozen-lockfile && pnpm check`.
3. Confirm clean zero-exit status across all gates on `main`.
4. Capture post-merge verification proof in `docs/evidence/PF-02/post-merge.md`.
5. Close Issue #3.

## Checklist

- [x] Issue intent matches the PR outcome.
- [x] Scope is strictly bounded.
- [x] Authority and invariants are explicit.
- [x] Tests and verification were actually executed.
- [x] Failure paths and negative behaviors were evaluated.
- [x] Security and tenant isolation boundaries were verified.
- [x] Observability additions are non-critical to business correctness.
- [x] Review findings were explicitly triaged (ACCEPTED / REJECTED / DEFERRED).
- [x] No secrets, private credentials, or temporary files are committed.
- [x] PR title follows Conventional Commits and is suitable as the squash commit subject on `main`.
