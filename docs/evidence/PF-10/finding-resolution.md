# PF-10 Finding Resolutions

Resolutions implemented in the same pass for each finding identified in `review-findings.md`:

1. **Prisma Migrator Role Retention**:
   - *Resolution*: Appended `RESET ROLE;` immediately following `ALTER INDEX ... RENAME TO ...;` in `packages/database/prisma/migrations/20260922000000_rename_supplier_unique_index/migration.sql`. Migrations now run smoothly under `procureflow_migrator`.

2. **Keycloak Readiness Port Discrepancy**:
   - *Resolution*: Updated the wait strategy in `scripts/api/smoke-compiled.mjs` to query the OIDC discovery endpoint on HTTP port 8080: `Wait.forHttp("/realms/procureflow/.well-known/openid-configuration", 8080).forStatusCode(200)`.

3. **Cross-Tenant Keyset Cursor Replay Attack**:
   - *Resolution*: Bound the cursor strictly to the tenant organization: `{ version: 1, organizationId, code }`. `SupplierCursorCodec.decode` checks that the cursor payload has `organizationId === routeOrganizationId`. If they do not match, an `InvalidSupplierCursorError` is thrown, returning HTTP 400 before any database query.

4. **Tenant Enumeration Oracle via Status Codes**:
   - *Resolution*: When `TenantAccessService` throws `OrganizationMembershipRequiredError`, the repository/controller catches and translates this to domain `OrganizationAccessDeniedError`, which maps strictly to HTTP 404 with message `"Organization not found."`. Callers receive the exact same 404 response whether the organization is missing or inaccessible.

5. **Silent Lowercasing vs Strict Rejection on Code**:
   - *Resolution*: Did not add `@Transform` lowercasing to `CreateSupplierDto.code`. Defined strict regex `@Matches(/^[a-z0-9]+(-[a-z0-9]+)*$/)` with `@Length(2, 63)`. Inputs like `ACME`, `acme-`, `-acme`, or `acme--industrial` are rejected with HTTP 400.

6. **UUIDv7 Compatibility**:
   - *Resolution*: Configured `new ParseUUIDPipe()` without restricting the version parameter to `'4'`. It accepts all RFC 9562 UUID versions including native UUIDv7, while rejecting malformed non-UUID strings. Verified with real generated UUIDv7 values in unit and e2e tests.
