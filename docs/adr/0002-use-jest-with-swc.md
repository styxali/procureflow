# ADR-0002: Use Jest 30 with SWC Transformation and Independent TypeScript Semantic Checking

* **Status:** Accepted
* **Date:** 2026-09-19
* **Decider:** Ali El Bousklaoui (@styxali)
* **Technical Scope:** Test runner architecture, test compilation, coverage instrumentation, and typecheck boundaries

---

## Context

ProcureFlow is an event-driven procurement system requiring fast local test feedback, strict static type safety, and predictable execution across workspace packages. As testing foundations are laid in PF-02, we need a testing architecture that satisfies four architectural requirements:

1. **Rapid Test Feedback**: Test compilation must be near-instantaneous during the TDD inner loop without running heavy type-checking on every test run.
2. **Uncompromising Type Safety**: Static semantic errors must never be hidden or bypassed because tests execute under an unchecking transformer.
3. **Accurate Native Coverage**: Code coverage collection must produce accurate line, function, statement, and branch metrics with minimal overhead.
4. **Stable Ecosystem Compatibility**: The test runner must integrate cleanly with monorepo workspaces, mocking libraries, and ecosystem tooling.

---

## Decision

We adopt **Jest 30** with **`@swc/jest`** for transformation, **`v8`** for coverage, and **`tsc`** as an independent mandatory quality gate:

1. **Jest 30 for Test Execution**:
   * Jest 30 serves as the primary test runner across all workspaces and packages.
   * Root orchestration delegates to workspace projects via `projects: ["<rootDir>/packages/*"]` in root `jest.config.cjs`.
   * Standardizes assertion matchers, test lifecycle hooks, and project configuration inheritance through `jest.base.cjs`.

2. **`@swc/jest` for TypeScript Transformation**:
   * SWC transforms TypeScript source and spec files to JavaScript on-the-fly during test runs.
   * Employs native Rust-based compilation, providing sub-second test startup and execution.
   * Type checking is explicitly excluded from SWC's execution path to maximize execution speed.

3. **Mandatory Independent TypeScript Checking (`tsc`)**:
   * Because `@swc/jest` strips types without checking semantic validity, `tsc --build --noEmit` is established as an independent, mandatory quality gate via `pnpm typecheck`.
   * Type checking is decoupled from test execution: tests run fast during local TDD, while semantic correctness is verified unconditionally before any PR integration via `pnpm check`.

4. **V8 Coverage Engine**:
   * Jest uses the native V8 coverage provider (`coverageProvider: "v8"`).
   * Generates fast, accurate coverage reports (`text`, `lcov`, `json-summary`) without Babel AST instrumentation overhead.
   * Enforces 100% statement, branch, function, and line coverage thresholds for foundational primitives such as `@procureflow/config`.

---

## Alternatives Considered

### 1. `ts-jest`
* **Evaluated**: Using `ts-jest` to perform full in-process TypeScript type checking and compilation during test runs.
* **Rejected**: `ts-jest` incurs severe startup and memory overhead because it runs the complete TypeScript compiler service on every test invocation. While type errors are surfaced during tests, this drastically slows down the TDD RED/GREEN/REFACTOR loop. Separating `@swc/jest` (fast transformation) and `tsc --noEmit` (independent check) provides superior developer velocity without compromising type safety.

### 2. Vitest
* **Evaluated**: Adopting Vitest as the primary test runner using Vite/esbuild.
* **Rejected**: While Vitest is fast and modern, Jest remains the enterprise standard for backend Node.js services with decades of proven stability, robust mocking, and universal ecosystem support. Vitest's ESM-first loader assumptions can introduce edge cases with complex Node backend packages, whereas Jest 30 with `@swc/jest` provides equivalent execution speed with maximum ecosystem predictability.

### 3. Babel (`@babel/preset-typescript`)
* **Evaluated**: Using Babel to strip TypeScript types for Jest execution.
* **Rejected**: `@swc/jest` is significantly faster than Babel (written in native Rust vs. JavaScript AST parsing) and requires simpler configuration without a proliferation of Babel plugins and presets.

### 4. Node.js Native Test Runner (`node:test`)
* **Evaluated**: Using the built-in `node:test` runner available in Node 24.
* **Rejected**: While `node:test` is appealing for zero-dependency test execution, its monorepo project orchestration, coverage aggregation, assertion ecosystem, and configuration ergonomics are less mature than Jest 30. Jest provides a richer multi-project abstraction, battle-tested CLI flags, and robust coverage reporting out of the box.

---

## Consequences

### Positive
* **Sub-Second Test Runs**: Unit tests execute in under 200 milliseconds, enabling immediate feedback during TDD cycles.
* **Clean Separation of Concerns**: Transformation plumbing (`@swc/jest`), test execution (`jest`), type correctness (`tsc`), and formatting (`prettier`) each have a single, distinct authority.
* **Accurate Native Coverage**: Built-in V8 coverage avoids instrumentation artifacts and measures real runtime execution lines.
* **Modular Configuration**: Workspaces inherit shared defaults from `jest.base.cjs` while maintaining package-level isolation.

### Trade-offs & Mitigations
* **Type Errors Not Caught by `jest` Alone**:
  * *Risk*: A developer could run `pnpm test` and see green tests even if type definitions contain errors.
  * *Mitigation*: `pnpm check` and the repository quality contract mandate `pnpm typecheck` (`tsc --build --noEmit`) as a required gate. Neither commits nor PR reviews are acceptable without clean `pnpm check` execution.

---

## Reconsideration Triggers

This decision will be formally re-evaluated if:
1. Native `node:test` and native Node TypeScript execution mature to provide enterprise-grade multi-project orchestration, coverage thresholds, and mocking parity with Jest.
2. Build or test execution times in large future application workspaces degrade under Jest to a point where an alternative runner yields decisive improvements.
