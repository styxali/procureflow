# PF-06 RED Verification Record

This document records the failing test executions observed during the RED phase of the Test-Driven Development (TDD) cycle for PF-06.

---

## 1. Test Suite: Database Configuration Unit Tests

**Command:**
```bash
pnpm --filter @procureflow/api test apps/api/src/database/database.config.spec.ts
```

**Observed Failure:**
```
FAIL @procureflow/api src/database/database.config.spec.ts
  ● Test suite failed to run

    Configuration error:

    Could not locate module ./database.config.js mapped as:
    $1.

      3 |   validateDatabaseUrl,
      4 |   resolveDatabaseConfig,
    > 5 |   readRequiredDatabaseConfig,
        |                         ^
      6 | } from "./database.config.js";

Test Suites: 1 failed, 1 total
Tests:       0 total
Snapshots:   0 total
```

---

## 2. Test Suite: DatabaseService Lifecycle Unit Tests

**Command:**
```bash
pnpm --filter @procureflow/api test apps/api/src/database/database.service.spec.ts
```

**Observed Failure:**
```
FAIL @procureflow/api src/database/database.service.spec.ts
  ● Test suite failed to run

    Configuration error:

    Could not locate module ./database.service.js mapped as:
    $1.

      13 | import { createDatabaseClient, Prisma } from "@procureflow/database";
    > 14 |
         | ^
      15 | describe("DatabaseService Runtime Lifecycle", () => {

Test Suites: 1 failed, 1 total
Tests:       0 total
Snapshots:   0 total
```

---

## 3. Test Suite: DatabaseHealthIndicator Unit Tests

**Command:**
```bash
pnpm --filter @procureflow/api test apps/api/src/health/database.health.spec.ts
```

**Observed Failure:**
```
FAIL @procureflow/api src/health/database.health.spec.ts
  ● Test suite failed to run

    Configuration error:

    Could not locate module ./database.health.js mapped as:
    $1.

      4 |
      5 | describe("DatabaseHealthIndicator", () => {
    > 6 |   let mockDatabaseService: jest.Mocked<Partial<DatabaseService>>;
        |                         ^
      7 |   let indicator: DatabaseHealthIndicator;

Test Suites: 1 failed, 1 total
Tests:       0 total
Snapshots:   0 total
```

---

## 4. Test Suite: HealthController Unit Tests

**Command:**
```bash
pnpm --filter @procureflow/api test apps/api/src/health/health.controller.spec.ts
```

**Observed Failure:**
```
FAIL @procureflow/api src/health/health.controller.spec.ts
  HealthController
    GET /health/live
      ✓ returns static process liveness without touching health check service (3 ms)
    GET /health/ready
      ✕ delegates to HealthCheckService with database indicator

  ● HealthController › GET /health/ready › delegates to HealthCheckService with database indicator

    TypeError: controller.getReady is not a function

      51 |       );
      52 |
    > 53 |       const result = await controller.getReady();
         |                                       ^
      54 |       expect(result).toBe(mockResult);

Test Suites: 1 failed, 1 total
Tests:       1 failed, 1 passed, 2 total
Snapshots:   0 total
```

---

## 5. Test Suite: Baseline Readiness Transition E2E

**Command:**
```bash
pnpm --filter @procureflow/api test apps/api/test/health-live.e2e-spec.ts
```

**Observed Failure:**
Prior to PF-06, `health-live.e2e-spec.ts` asserted that `GET /health/ready` returned HTTP 404 (non-existent). Once `HealthController` introduced the route without database credentials, `GET /health/ready` returned HTTP 503 instead of 404:

```
FAIL @procureflow/api test/health-live.e2e-spec.ts
  Health Liveness (e2e)
    ✓ GET /health/live returns HTTP 200 with status=ok and service=procureflow-api (30 ms)
    ✕ GET /health/ready does NOT exist (HTTP 404) (12 ms)

  ● Health Liveness (e2e) › GET /health/ready does NOT exist (HTTP 404)

    expected 404 "Not Found", got 503 "Service Unavailable"

      36 |   it("GET /health/ready does NOT exist (HTTP 404)", async () => {
      37 |     const server = app.getHttpServer() as Server;
    > 38 |     await request(server).get("/health/ready").expect(404);
         |                                                ^
      39 |   });
```
