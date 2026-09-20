# PF-11 Test Results Summary

## Automated Unit Tests

All unit tests across domain, application, infrastructure, and presentation layers pass with 100% test coverage:

- `apps/api/src/auth/presentation/strategies/jwt.strategy.spec.ts`: PASS (verified `emailVerified: boolean` extraction and security invariants).
- `apps/api/src/authorization/domain/organization-permission.spec.ts`: PASS (verified exact permission matrix: OWNER has 3 permissions, MEMBER has 1).
- `apps/api/src/authorization/application/organization-authorization.service.spec.ts`: PASS (verified execution inside transaction, 404 on missing org, 403 on permission denial).
- `apps/api/src/memberships/domain/invitation-token.spec.ts`: PASS (verified 32 random bytes, 43 Base64URL chars, 64-char SHA-256 hash).
- `apps/api/src/memberships/application/create-invitation.service.spec.ts`: PASS (verified email normalization, secret generation before transaction, 7-day expiration).
- `apps/api/src/memberships/application/accept-invitation.service.spec.ts`: PASS (verified unverified email rejection, token hash matching, 404 uniform disclosure).
- `apps/api/src/memberships/presentation/create-invitation.dto.spec.ts`: PASS (verified email validation, whitespace trimming, normalization, unknown properties rejection).
- `apps/api/src/memberships/presentation/accept-invitation.dto.spec.ts`: PASS (verified 43-char regex, base64url alphabet, unknown properties rejection).
- `apps/api/src/memberships/presentation/organization-invitations.controller.spec.ts`: PASS (verified 201 response mapping, 409 conflict mapping, no internal leaks).
- `apps/api/src/memberships/presentation/accept-invitations.controller.spec.ts`: PASS (verified 201 acceptance response mapping, 404 mapping).

## Automated Integration / E2E Tests

Ran against real PostgreSQL 18 Testcontainers with real OIDC JWT strategy and restricted `procureflow_app` role:

- `apps/api/test/organization-invitations.e2e-spec.ts`: 15 of 15 PASS
  1. Alice OWNER creates invitation with 201 Created and correct response schema.
  2. Database stores SHA-256 hash only, no plaintext token, acceptedAt/revokedAt null.
  3. Duplicate active invitation in same organization returns 409 Conflict.
  4. Same invited email in another organization succeeds with 201 Created.
  5. Member lacking `membership:invite` permission receives 403 Forbidden.
  6. Non-existent invitation token returns uniform 404 Not Found.
  7. Invitee with different verified email returns uniform 404 Not Found.
  8. Invitee with `email_verified: false` returns uniform 404 Not Found.
  9. Verified Bob accepts invitation with 201 Created; second acceptance attempt returns uniform 404 Not Found.
  10. Concurrent acceptance attempts race safely yielding `[201, 404]` and exactly 1 membership created.
  11. Expired active invitation is revoked and replaced upon new invitation creation.
  12. Bob (new MEMBER) lists suppliers with 200 OK.
  13. Bob (new MEMBER) attempting to create supplier receives 403 Forbidden.
  14. Organization invitation table has RLS enabled and forced.
  15. Unauthenticated requests to invitation endpoints return 401 Unauthorized.

- `apps/api/test/suppliers.e2e-spec.ts`: 27 of 27 PASS
  - Alice (OWNER) creates supplier: 201 Created.
  - Bob (MEMBER) creates supplier: 403 Forbidden (`"Insufficient organization permission."`).
  - Bob (MEMBER) lists suppliers: 200 OK.
  - Organization not found / non-member returns 404 Not Found.
  - Code uniqueness, pagination, cursor binding, and RLS integrity verified.
