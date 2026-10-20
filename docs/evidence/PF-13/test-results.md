# PF-13 Test Results (Executed Evidence)

All commands below were executed with Node 24.18.0 via:

`source ~/.nvm/nvm.sh && nvm use 24.18.0`

## Focused verification

1) Controller precondition/ETag unit tests

- Command:
  - `pnpm --filter @procureflow/api exec jest apps/api/src/suppliers/presentation/suppliers.controller.spec.ts --runInBand`
- Exit code: `0`
- Result: `29 passed`

2) Update fingerprint unit tests

- Command:
  - `pnpm --filter @procureflow/api exec jest apps/api/src/idempotency/application/request-fingerprint.spec.ts --runInBand`
- Exit code: `0`
- Result: `14 passed`

3) Supplier domain + repository unit regressions

- Command:
  - `pnpm --filter @procureflow/api exec jest apps/api/src/suppliers/domain/supplier.entity.spec.ts apps/api/src/suppliers/infrastructure/prisma-supplier.repository.spec.ts --runInBand`
- Exit code: `0`
- Result: `17 passed`

4) PF-13 PATCH E2E section

- Command:
  - `pnpm --filter @procureflow/api exec jest test/suppliers.e2e-spec.ts --testNamePattern 'G\. PF-13 Supplier PATCH Contract' --runInBand`
- Exit code: `0`
- Result: `17 passed`, `30 skipped`

## Regression verification

5) Full suppliers E2E suite

- Command:
  - `pnpm --filter @procureflow/api exec jest test/suppliers.e2e-spec.ts --runInBand`
- Exit code: `0`
- Result: `47 passed`

6) Full PF-12 supplier idempotency E2E suite

- Command:
  - `pnpm --filter @procureflow/api exec jest test/supplier-idempotency.e2e-spec.ts --runInBand`
- Exit code: `0`
- Result: `21 passed`

## Concurrency-specific outcomes (from PF-13 E2E section)

- Different keys race: observed status set `{200, 412}` with final version `2`.
- Same key identical race: observed status set `{200, 200}` with replay body+ETag equality and final version `2`.

## Notes

- A non-escalated sandbox run failed with local listener permission (`listen EPERM 127.0.0.1`).
- E2E evidence above uses the same commands executed with required escalation for Testcontainers/local listener access.

## Final release gate

Final command:

- `pnpm check`

Final result:

- Exit code: `0`
- `jest --coverage --runInBand`: `72` test suites passed, `474` tests passed, `0` failed
- Coverage gate: `100%` statements/branches/functions/lines achieved
- `scripts/api/smoke-compiled.mjs`: healthy DB smoke PASS, unavailable DB smoke PASS, bootstrap failure drill PASS

Intermediate gate failures that were corrected:

- Prettier violations in supplier files -> formatted and revalidated
- ESLint/type errors in PF-13 supplier files/tests -> fixed with typed-safe assertions and metadata parsing
- Coverage gaps introduced by new PF-13 branches -> added focused supplier service/repository/DTO tests
- Compiled smoke failure due strict `If-Match` contract mismatch -> updated smoke script to send strong quoted ETags
