title:	Establish TypeScript and Jest testing baseline
state:	OPEN
author:	styxali (Ali Elb)
labels:
comments:	0
assignees:	styxali (Ali Elb)
projects:
milestone:
issue-type:
parent:
sub-issues:
sub-issues-completed:
blocked-by:
blocking:
number:	3
--
## Problem

ProcureFlow has repository governance but no shared TypeScript compiler, formatter, linter, test runner, or executable workspace package.

## Outcome

Establish the strict local TypeScript/Jest/SWC/ESLint/Prettier baseline and exercise the first complete RED/GREEN/REFACTOR cycle.

## Acceptance criteria

- [ ] Strict TypeScript baseline exists.
- [ ] noUncheckedIndexedAccess is enabled and negatively proven.
- [ ] exactOptionalPropertyTypes is enabled and negatively proven.
- [ ] Jest 30 executes TypeScript tests through SWC.
- [ ] TypeScript checking remains independent from Jest.
- [ ] ESLint uses flat type-aware configuration.
- [ ] Focused Jest tests are rejected.
- [ ] Prettier owns formatting.
- [ ] Root tooling dependencies are exactly pinned.
- [ ] @procureflow/config is a valid workspace package.
- [ ] readRequiredEnvironmentVariable is developed through RED/GREEN/REFACTOR.
- [ ] MissingEnvironmentVariableError exposes the variable name but never its value.
- [ ] Initial primitive reaches 100% branch/function/line/statement coverage.
- [ ] Build emits JavaScript and declarations.
- [ ] Repository verifier covers the new tooling contract.
- [ ] Negative TypeScript and ESLint probes are recorded.
- [ ] Full local verification passes.
- [ ] Risk and failure-mode review and finding triage are recorded.
- [ ] Main is reverified after squash merge.

## Non-goals

No NestJS, Next.js, PostgreSQL, Prisma, Testcontainers, RabbitMQ, Redis, Docker application topology, GitHub Actions, act, runtime telemetry, Azure deployment, AI runtime integration, or benchmark.

## Authority / invariants

- TypeScript owns static type correctness.
- Jest owns runtime test execution.
- SWC transforms tests but does not replace TypeScript checking.
- Prettier owns formatting.
- Environment errors never disclose environment values.
- Maintainer controls Git and GitHub history.
- Development tooling may implement and verify but must not execute git, gh, hub, or modify .git.

## Evidence

docs/evidence/PF-02/
