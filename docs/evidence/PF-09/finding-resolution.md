# PF-09 Finding Resolution

All review findings identified during the implementation pass have been resolved:

1. **`jwks-rsa` Resolution:**
   * Pinned `jwks-rsa@3.1.0` in `apps/api/package.json`.
   * Version `3.1.0` utilizes universal `jose@4`, resolving the pure ESM import conflict in Jest while providing the exact same `passportJwtSecret` API surface.

2. **Prisma Compound Key Alignment:**
   * Updated `packages/database/src/auth-transaction.ts` and `auth-transaction.spec.ts` to use `authIssuer_authSubject` for `user.upsert` and `organizationId_userId` for `organizationMembership.findUnique`.
   * Type checks and unit tests now execute cleanly.

3. **Prototype Integrity Fix:**
   * Explicitly set prototype chain in `OrganizationMembershipRequiredError` constructor:
     `Object.setPrototypeOf(this, OrganizationMembershipRequiredError.prototype);`
   * Unit tests verify `toBeInstanceOf(Error)` and `toBeInstanceOf(OrganizationMembershipRequiredError)`.

4. **RLS Verification Alignment:**
   * Updated `oidc-authentication.e2e-spec.ts` to verify physical database persistence using `adminPrisma`, while also asserting that `appClient.prisma.user.findMany()` outside an active transaction returns 0 rows.
   * This provides dual verification: confirming rows were committed, and proving RLS blocks unauthorized queries by the runtime role.

5. **Test Suite Evolution:**
   * Updated `create-organization.e2e-spec.ts` to deploy all committed migrations (`20260919000000`, `20260920000000`, `20260921000000`), spin up ephemeral JWKS server, assert HTTP 401 on unauthenticated calls, and pass valid Bearer tokens for authenticated tests.
   * Updated `scripts/api/smoke-compiled.mjs` to assert that unauthenticated `POST /v1/organizations` returns HTTP 401 Unauthorized while maintaining health check and role verification drills.
