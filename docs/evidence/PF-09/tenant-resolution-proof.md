# PF-09 Tenant Resolution Proof

## Invariants Verified

1. **Cross-Tenant Access Rejection:**
   - Alice is OWNER of Organization A.
   - Bob is OWNER of Organization B.
   - Executing `TenantAccessService.run(alicePrincipal, orgAId, ...)` succeeds and resolves membership.
   - Executing `TenantAccessService.run(alicePrincipal, orgBId, ...)` is rejected with `OrganizationMembershipRequiredError`.
   - Executing `TenantAccessService.run(bobPrincipal, orgAId, ...)` is rejected with `OrganizationMembershipRequiredError`.

2. **Membership Before Tenant Context:**
   - In `runInAuthorizedTenantTransaction`:
     - Membership lookup is performed *before* invoking `set_config('app.current_organization_id', organizationId, true)`.
     - In unit tests and integration tests, when membership lookup fails:
       - The transaction immediately throws `OrganizationMembershipRequiredError`.
       - PostgreSQL query logs confirm `set_config('app.current_organization_id', ...)` was never executed.
       - The callback operation was never executed.

3. **PF-08 Supplier RLS Defense-in-Depth:**
   - When an operation runs through `TenantAccessService.run` for a verified tenant:
     - `app.current_organization_id` is set to the target organization.
     - Queries against `suppliers` return only rows for that specific organization.
     - A non-member cannot access suppliers because membership rejection halts execution before the database tenant context can be set.
