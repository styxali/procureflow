# PF-09 Red Phase Evidence

Prior to implementation, the system lacked:
1. OIDC access token validation: requests without tokens succeeded on business routes like `POST /v1/organizations`.
2. Internal user identities: no database tables existed to store or resolve external issuer+subject credentials.
3. Organization memberships: no authority records existed to determine whether a caller belonged to an organization.
4. Tenant verification boundary: any caller with an organization ID could theoretically execute operations without identity or membership checks.

### Initial Verification Failures
* `POST /v1/organizations` without `Authorization` header returned `201 Created` instead of `401 Unauthorized`.
* Attempting to import `@procureflow/database` transaction helpers `runInAuthenticatedTransaction` or `runInAuthorizedTenantTransaction` failed (symbols undefined).
* `TenantAccessService` and `AuthModule` did not exist in `apps/api`.
