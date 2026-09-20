# ProcureFlow PF-02 — TypeScript Quality Baseline and First TDD Cycle

**Project:** PF-02
**Status:** Approved for implementation
**Depends on:** PF-01 merged and post-merge verified
**Risk:** developer tooling / test infrastructure / repository contract

## Outcome

Establish the local TypeScript quality and testing contract inherited by later ProcureFlow packages and applications.

PF-02 deliberately introduces the engineering system before application complexity.

## Scope

- strict shared TypeScript configuration
- root TypeScript project references
- Jest 30
- SWC transformation for Jest
- separate mandatory TypeScript checking
- type-aware ESLint flat configuration
- Prettier
- exact-pinned root development tooling
- first buildable workspace package: @procureflow/config
- readRequiredEnvironmentVariable
- MissingEnvironmentVariableError
- RED / GREEN / REFACTOR proof
- V8 coverage
- TypeScript strictness negative probes
- focused-test lint negative probe
- ADR-0002
- repository verifier extension
- factual PF-02 evidence
- risk and failure-mode review and finding triage

## Non-goals

PF-02 does not introduce NestJS, Next.js, PostgreSQL, Prisma, Testcontainers, RabbitMQ, Redis, BullMQ, Docker application topology, CI, act, runtime observability, Azure, ACR, AI provider code, secrets management, or benchmarks.

## Authority

- TypeScript owns semantic type correctness.
- Jest owns runtime test execution.
- SWC is transformation plumbing only.
- Prettier owns formatting.
- Maintainer owns Git/GitHub history.
- Automation may modify files and run non-Git verification only.

## Required tooling contract

Resolve and exactly pin the compatible current versions of:

- typescript
- @types/node aligned with repository Node major
- jest 30
- @types/jest 30
- @swc/core
- @swc/jest
- eslint
- @eslint/js
- typescript-eslint
- eslint-plugin-jest
- eslint-config-prettier
- prettier
- globals

If a selected major or configuration API is materially incompatible with this architecture, stop and report rather than silently substituting another architecture.

## TypeScript contract

At minimum preserve strict=true, noUncheckedIndexedAccess=true, exactOptionalPropertyTypes=true, noImplicitOverride=true, noImplicitReturns=true, noFallthroughCasesInSwitch=true, useUnknownInCatchVariables=true, isolatedModules=true, and forceConsistentCasingInFileNames=true.

## TDD behavior

The implementation must demonstrate:

1. RED — required environment-value behavior specified before implementation.
2. GREEN — minimum readRequiredEnvironmentVariable implementation.
3. REFACTOR RED — typed MissingEnvironmentVariableError contract specified.
4. REFACTOR GREEN — typed error implemented without changing successful behavior.

For the compact PF workflow, preserve these transitions through actual captured test/typecheck output rather than stopping for separate commits between every TDD phase.

## Security contract

- tests use synthetic values only
- no .env files
- no real credentials
- missing-value errors contain the variable name only
- evidence must not contain environment values or secrets

## Negative proof

PF-02 must prove rather than merely configure:

- noUncheckedIndexedAccess failure
- exactOptionalPropertyTypes failure
- jest/no-focused-tests failure

Temporary probes must be removed after evidence capture.

## Verification

Final local verification must include:

- frozen install
- formatting check
- lint
- independent typecheck
- tests
- coverage
- build
- repository verifier
- aggregate pnpm check

No GitHub CI exists yet. Absence of remote checks must never be described as CI passing.

## Evidence

Persist factual evidence under docs/evidence/PF-02, including baseline/metadata, implementation notes, RED/GREEN/REFACTOR output, negative probes, coverage/build/full verification, limitations, review findings, finding resolution, and final PR description.

## Review gate

Rigorous inspection must challenge strictness inheritance, SWC/Jest separation, typed ESLint, exact dependency pins, workspace/build correctness, generated-file exclusion, secret non-leakage, TDD validity, coverage claims, verifier coverage, and scope boundaries.

Every real finding is ACCEPTED, REJECTED WITH REASON, or DEFERRED WITH EXPLICIT TARGET.

## Merge gate

PF-02 is ready only when all applicable local gates pass, accepted findings are resolved, evidence is factual, the PR body matches reality, and no future application/infrastructure scope leaked into this PR.

Merge by squash, reverify main, attach post-merge proof, then close the issue.
