# PF-09 Review Findings

During the implementation pass of PF-09, the following findings were discovered and investigated:

1. **`jwks-rsa` Version and ESM Dependency Conflict:**
   * *Finding:* `jwks-rsa@4.1.0` relies on `jose@6`, which is distributed as pure ESM. When running Jest in CJS mode for integration tests, this triggered `Must use import to load ES Module`.
   * *Impact:* Test execution failure during token validation strategy setup.

2. **Prisma 7 Compound Unique Identifier Types:**
   * *Finding:* Under Prisma 7, composite unique keys declared as `@@unique([authIssuer, authSubject], map: "...")` produce generated types keyed by the camelCase model property names (`authIssuer_authSubject`), not the database constraint map name.
   * *Impact:* Type error and runtime mismatch if using `users_auth_issuer_auth_subject_key`.

3. **Custom Error Subclassing in TypeScript:**
   * *Finding:* When compiling to CommonJS/ES2022, custom classes extending `Error` (`OrganizationMembershipRequiredError`) can lose prototype link integrity in `instanceof` checks.
   * *Impact:* Failure in `expect(err).toBeInstanceOf(OrganizationMembershipRequiredError)`.

4. **Runtime Role RLS Interception of Direct Queries:**
   * *Finding:* In integration testing, calling `appClient.prisma.user.findMany()` outside an interactive transaction returned zero rows because `procureflow_app` is subject to RLS and has no active context outside `runInAuthenticatedTransaction`.
   * *Impact:* Direct out-of-transaction assertion needed admin verification.

5. **Legacy Test Suite Assumptions:**
   * *Finding:* `create-organization.e2e-spec.ts` and `smoke-compiled.mjs` were written prior to PF-09 when `POST /v1/organizations` was public and unauthenticated.
   * *Impact:* Regression failures if left expecting 201 without Bearer tokens.
