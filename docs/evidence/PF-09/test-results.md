# PF-09 Test Results

## 1. Focused E2E Integration Suite: OIDC Authentication & Tenant Resolution
* Command: `pnpm --filter @procureflow/api exec jest test/oidc-authentication.e2e-spec.ts --runInBand`
* Status: **PASS** (16/16 test blocks, covering all 22 required items)
* Time: 7.08 s

### Test Breakdown
- A. Token Validation & Rejection Proofs
  - 1. missing token -> 401: PASS
  - 2. wrong issuer -> 401: PASS
  - 3. wrong audience -> 401: PASS
  - 4. expired token -> 401: PASS
  - 5. bad signature -> 401: PASS
  - 6. non-RS256 algorithm (e.g. HS256) -> 401: PASS
- B. Identity Provisioning, Membership & Organization Creation Proofs
  - 7, 8, 9. Alice authenticated -> creates Organization A, internal User exists once, OWNER membership exists: PASS
  - 10, 11, 12. Bob authenticated -> creates Organization B, internal User exists once, OWNER membership exists: PASS
  - 13, 14, 15. Alice resolves A, Alice cannot resolve B, Bob cannot resolve A: PASS
  - 16. membership denial occurs BEFORE organization tenant context is set: PASS
  - 17. transaction-local auth/user/tenant settings are absent after commit: PASS
  - 18. repeated Alice token reuses same User without creating duplicate: PASS
  - 19. Alice email/profile change updates profile but not identity: PASS
  - 20. duplicate membership cannot exist (PostgreSQL uniqueness constraint): PASS
  - 21. atomic organization/member failure rolls back: PASS
  - 22. PF-08 Supplier RLS remains isolated when operation runs through verified tenant executor: PASS

## 2. Updated API E2E Suite: Organization Creation
* Command: `pnpm --filter @procureflow/api exec jest test/create-organization.e2e-spec.ts --runInBand`
* Status: **PASS** (10/10 tests)
* Time: 7.82 s
* Verifies unauthenticated 401 check, valid authenticated creation, duplicate slug 409, and strict validation.

## 3. Database Unit & Integration Suites
* Command: `pnpm --filter @procureflow/database test`
* Status: **PASS** (14/14 test suites, 74/74 tests)
* Time: 46.06 s
* Verifies `supplier-rls.e2e-spec.ts`, `auth-transaction.spec.ts`, and core database invariants.

## 4. API Unit & E2E Suites
* Command: `pnpm --filter @procureflow/api test:coverage`
* Status: **PASS** (22/22 test suites, 127/127 tests, 100% coverage on stmts, branch, funcs, lines)
* Time: 14.47 s

## 5. Full Repository Gate Check (`pnpm check`)
* Command: `pnpm check`
* Status: **PASS** (37/37 test suites, 211/211 tests, 0 lint warnings/errors, 100% global coverage threshold met, compiled process container smoke tests pass)
