# PF-02 Implementation Notes

These notes document the technical design, architectural decisions, and toolchain resolution strategy for **PF-02 — TypeScript Quality Baseline and First TDD Cycle**.

---

## 1. Toolchain Resolution and Exact Pinning Strategy

ProcureFlow requires exact pinning (no `^`, `~`, `*`, or floating ranges) across all root development dependencies:

* **TypeScript**: `typescript` (modern stable 5.x)
* **Node Types**: `@types/node` aligned with repository Node major (`^24` resolved to exact patch version)
* **Test Runner**: `jest` (30.x) and `@types/jest` (30.x)
* **Compiler / Transformer**: `@swc/core` and `@swc/jest`
* **Linter**: `eslint` (9.x flat config), `@eslint/js`, `typescript-eslint` (8.x), `eslint-plugin-jest`, `eslint-config-prettier`, `globals`
* **Formatter**: `prettier`

All versions will be resolved through pnpm, exactly pinned in root `package.json`, and verified to contain zero range prefixes.

---

## 2. TypeScript Strictness Baseline

Inherited by all workspaces via `tsconfig.base.json`:
* `strict: true` (enables all strict type-checking options)
* `noUncheckedIndexedAccess: true` (treats property/index lookups as possibly `undefined`)
* `exactOptionalPropertyTypes: true` (disallows assigning `undefined` to optional properties unless explicitly typed as union with `undefined`)
* `noImplicitOverride: true`
* `noImplicitReturns: true`
* `noFallthroughCasesInSwitch: true`
* `useUnknownInCatchVariables: true`
* `isolatedModules: true`
* `forceConsistentCasingInFileNames: true`

---

## 3. Jest and SWC Architecture

* **Runtime Transformation**: `@swc/jest` transforms TypeScript test files on-the-fly for rapid execution without typechecking during test runs.
* **Independent Type Checking**: `tsc --noEmit` is retained as a separate, mandatory quality gate via `pnpm typecheck`. Type errors cannot hide behind test runs.
* **Coverage**: Jest uses the built-in V8 coverage provider (`coverageProvider: "v8"`).
* **Coverage Thresholds**: 100% statement, branch, function, and line coverage enforced for the initial `@procureflow/config` primitive.

---

## 4. ESLint Flat Configuration

* **Flat Config**: `eslint.config.mjs` using `@eslint/js` and `typescript-eslint`.
* **Type-Aware Linting**: Configured with `projectService: true` or `tsconfigRootDir: import.meta.dirname` to enforce typed lint rules without taxing non-TypeScript configuration files.
* **Focused Test Rejection**: `eslint-plugin-jest` configured with `jest/no-focused-tests: "error"`.
* **Prettier Integration**: `eslint-config-prettier` turns off all conflicting formatting rules; Prettier owns code formatting exclusively.

---

## 5. First Workspace Package: `@procureflow/config`

* **Path**: `packages/config`
* **Package Name**: `@procureflow/config`
* **Responsibilities**: Provides typed, safe environment variable resolution primitives.
* **Exports**:
  * `readRequiredEnvironmentVariable(name, environment)`
  * `MissingEnvironmentVariableError`
* **Security Contract**: Never discloses actual environment values in error messages, stack traces, or logs. Exposes only the variable name.

---

## 6. TDD RED / GREEN / REFACTOR Plan

* **Phase 1 (RED)**: Write unit test specification in `environment.spec.ts` asserting non-empty string return, missing error, empty error, and whitespace error. Run test/typecheck and capture failure in `red-test-output.txt` and `red-typecheck-output.txt`.
* **Phase 2 (GREEN)**: Implement minimal functional `readRequiredEnvironmentVariable` in `environment.ts`. Run test and capture success.
* **Phase 3 (REFACTOR RED)**: Introduce typed `MissingEnvironmentVariableError` specification with `variableName` property and safe message. Capture refactor failure before implementation.
* **Phase 4 (REFACTOR GREEN)**: Implement `MissingEnvironmentVariableError` and update `readRequiredEnvironmentVariable` to throw it. Verify 100% test coverage.
