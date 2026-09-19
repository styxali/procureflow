# PF-02 Adversarial Self-Review Findings

* **Review Type:** AI-assisted adversarial self-review
* **Scope:** ProcureFlow PF-02 (TypeScript Quality Baseline and First TDD Cycle)
* **Date:** 2026-09-19
* **Reviewer:** Antigravity (Pair Programming Assistant)

---

## Findings Summary

| ID | Title | Severity | Disposition |
|---|---|---|---|
| PF02-REV-001 | TypeScript 7.0 Incompatibility with typescript-eslint | HIGH | ACCEPTED — Resolved in PF-02 |
| PF02-REV-002 | Jest ESM NodeNext Relative Import Resolution Failure | MEDIUM | ACCEPTED — Resolved in PF-02 |
| PF02-REV-003 | Jest Coverage Option Project-Level Validation Warning | LOW | ACCEPTED — Resolved in PF-02 |
| PF02-REV-004 | ESLint Conditional Expect Rule Violation in Error Spec | LOW | ACCEPTED — Resolved in PF-02 |

---

## Detailed Findings

### PF02-REV-001: TypeScript 7.0 Incompatibility with typescript-eslint

* **Severity:** HIGH
* **Exact Evidence:**
  When `typescript` was installed via `latest`, `typescript@7.0.2` was resolved. Running `typescript-eslint` threw a fatal error:
  ```text
  Error: typescript-eslint does not support TS 7.0.
  Please see https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/#running-side-by-side-with-typescript-6.0
  ```
* **Failure Scenario:**
  `pnpm lint` crashes completely on startup, blocking static linting across all TypeScript files.
* **Smallest Correction:**
  Exact-pin `typescript` to `5.9.3` in `package.json`, which is the latest stable 5.x release satisfying `typescript-eslint@8.70.0` peerDependency range (`>=4.8.4 <6.1.0`).
* **Disposition:** ACCEPTED — Resolved in PF-02.

---

### PF02-REV-002: Jest ESM NodeNext Relative Import Resolution Failure

* **Severity:** MEDIUM
* **Exact Evidence:**
  In NodeNext TypeScript, imports of relative files use `.js` extension (e.g. `from "./environment.js"`). Under default Jest CommonJS resolution, Jest attempted to look for literal `./environment.js` on disk and failed with:
  ```text
  Cannot find module './environment.js' from 'src/environment.spec.ts'
  ```
* **Failure Scenario:**
  Tests fail to execute even when TypeScript typechecking passes cleanly.
* **Smallest Correction:**
  Configure `moduleNameMapper: { "^(\\.{1,2}/.*)\\.js$": "$1" }` in `jest.base.cjs` so Jest cleanly maps relative `.js` imports to the source TypeScript files during test execution.
* **Disposition:** ACCEPTED — Resolved in PF-02.

---

### PF02-REV-003: Jest Coverage Option Project-Level Validation Warning

* **Severity:** LOW
* **Exact Evidence:**
  When `coverageReporters` and `coverageThreshold` were defined in `packages/config/jest.config.cjs` (inheriting from `jest.base.cjs`), Jest multi-project orchestration outputted warnings:
  ```text
  ● Validation Warning:
    Option "coverageReporters" is not supported in an individual project configuration. Move it to the root configuration.
  ● Validation Warning:
    Option "coverageThreshold" is not supported in an individual project configuration. Move it to the root configuration.
  ```
* **Failure Scenario:**
  Noisy Jest configuration warnings; thresholds placed in project configs are ignored by the root Jest CLI.
* **Smallest Correction:**
  Centralize `coverageReporters` and `coverageThreshold` in root `jest.config.cjs` and keep `packages/config/jest.config.cjs` scoped to project identity (`displayName`, `rootDir`).
* **Disposition:** ACCEPTED — Resolved in PF-02.

---

### PF02-REV-004: ESLint Conditional Expect Rule Violation in Error Spec

* **Severity:** LOW
* **Exact Evidence:**
  Initial implementation of `environment.spec.ts` placed `expect` assertions inside a `catch` block of a `try/catch`. Running `eslint .` flagged:
  ```text
  /Users/dev/Desktop/Ali/Projects/procureflow/packages/config/src/environment.spec.ts
    76:7 error Avoid calling `expect` conditionally jest/no-conditional-expect
  ```
* **Failure Scenario:**
  If the target function failed to throw, the catch block was skipped and no assertions ran, giving a false positive or hiding failures.
* **Smallest Correction:**
  Capture the caught error into a local variable (`let caughtError: unknown;`) and execute `expect` assertions unconditionally outside the `try/catch` block.
* **Disposition:** ACCEPTED — Resolved in PF-02.
