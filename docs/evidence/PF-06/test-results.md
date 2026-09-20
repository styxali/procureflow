# PF-06 Test Results and Coverage Record

This document records the automated verification results for PF-06, including unit tests, Testcontainers integration tests, and monorepo coverage thresholds.

---

## 1. Test Suite Summary

| Scope | Suite Path | Tests | Duration | Result |
|---|---|---|---|---|
| API Unit | `apps/api/src/database/database.config.spec.ts` | 10 passed | 0.20s | **PASS** |
| API Unit | `apps/api/src/database/database.service.spec.ts` | 7 passed | 0.45s | **PASS** |
| API Unit | `apps/api/src/health/database.health.spec.ts` | 3 passed | 0.47s | **PASS** |
| API Unit | `apps/api/src/health/health.controller.spec.ts` | 2 passed | 0.48s | **PASS** |
| API E2E | `apps/api/test/health-live.e2e-spec.ts` | 2 passed | 0.79s | **PASS** |
| API Integration | `apps/api/test/database-readiness.e2e-spec.ts` | 7 passed | 5.55s | **PASS** |
| Database Integration | `packages/database/test/database-persistence.e2e-spec.ts` | 6 passed | 18.13s | **PASS** |
| Database Integration | `packages/database/test/red-migration.e2e-spec.ts` | 2 passed | 13.72s | **PASS** |
| Database Integration | `packages/database/test/pool-bounded-failure.e2e-spec.ts` | 2 passed | 9.80s | **PASS** |
| Database Integration | `packages/database/test/vacuum-drill.e2e-spec.ts` | 2 passed | 11.60s | **PASS** |
| Database Integration | `packages/database/test/wal-drill.e2e-spec.ts` | 2 passed | 7.03s | **PASS** |
| Database Integration | `packages/database/test/open-handles.e2e-spec.ts` | 2 passed | 8.34s | **PASS** |
| Database Unit | `packages/database/src/client.spec.ts` | 4 passed | 0.15s | **PASS** |
| Database Unit | `packages/database/src/config.spec.ts` | 6 passed | 0.15s | **PASS** |
| Database Unit | `packages/database/src/direct.spec.ts` | 5 passed | 0.14s | **PASS** |
| Database Unit | `packages/database/src/index.spec.ts` | 7 passed | 0.15s | **PASS** |
| Database Unit | `packages/database/src/budget.spec.ts` | 3 passed | 0.15s | **PASS** |
| Config Unit | `packages/config/src/environment.spec.ts` | 2 passed | 0.13s | **PASS** |

**Total:** 18 test suites passed, 78 tests passed, 0 failed.

---

## 2. Monorepo Coverage Table

```
-------------------|---------|----------|---------|---------|-------------------
File               | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s
-------------------|---------|----------|---------|---------|-------------------
All files          |     100 |      100 |     100 |     100 |
 apps/api/src      |     100 |      100 |     100 |     100 |
  app.module.ts    |     100 |      100 |     100 |     100 |
 ...i/src/database |     100 |      100 |     100 |     100 |
  ...ase.config.ts |     100 |      100 |     100 |     100 |
  ...ase.module.ts |     100 |      100 |     100 |     100 |
  ...se.service.ts |     100 |      100 |     100 |     100 |
  ...ase.tokens.ts |     100 |      100 |     100 |     100 |
 ...api/src/health |     100 |      100 |     100 |     100 |
  ...ase.health.ts |     100 |      100 |     100 |     100 |
  ...controller.ts |     100 |      100 |     100 |     100 |
  health.module.ts |     100 |      100 |     100 |     100 |
 ...ges/config/src |     100 |      100 |     100 |     100 |
  environment.ts   |     100 |      100 |     100 |     100 |
  index.ts         |     100 |      100 |     100 |     100 |
 ...s/database/src |     100 |      100 |     100 |     100 |
  budget.ts        |     100 |      100 |     100 |     100 |
  client.ts        |     100 |      100 |     100 |     100 |
  config.ts        |     100 |      100 |     100 |     100 |
  direct.ts        |     100 |      100 |     100 |     100 |
  index.ts         |     100 |      100 |     100 |     100 |
-------------------|---------|----------|---------|---------|-------------------
```

---

## 3. Handle Leak Check

Executed with Jest `--detectOpenHandles --forceExit=false`:

```bash
$ jest --detectOpenHandles --forceExit=false
PASS @procureflow/api test/database-readiness.e2e-spec.ts
PASS @procureflow/api test/health-live.e2e-spec.ts
PASS @procureflow/api src/health/health.controller.spec.ts
PASS @procureflow/api src/health/database.health.spec.ts
PASS @procureflow/api src/database/database.service.spec.ts
PASS @procureflow/api src/database/database.config.spec.ts

Test Suites: 6 passed, 6 total
Tests:       31 passed, 31 total
Snapshots:   0 total
Time:        5.084 s
Ran all test suites.
```

No open handles or lingering timers were detected; processes exited cleanly.

---

## 4. Clean-State Node 24.18.x Verification (Post Hosted Run 35510276248)

Following the resolution of the fresh-checkout workspace type resolution issue observed in hosted run 35510276248, all `dist/` directories were removed and full verification was re-executed under supported Node v24.18.0:

```bash
# Node runtime confirmation
$ node -v
v24.18.0

# Clean build outputs
$ rm -rf packages/*/dist apps/*/dist

# Full verification gates
$ pnpm check
[PASS] pnpm ci:quick (repo:check, format:check, db:generate, eslint ., tsc --build --noEmit)
[PASS] pnpm ci:deep (db:generate, test:coverage [18 suites / 78 tests passing], build, smoke-compiled, db:budget:check)
```

All gates exited with code 0 without requiring prior production build artifacts.
