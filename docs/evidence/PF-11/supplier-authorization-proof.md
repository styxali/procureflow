# PF-11 Supplier Authorization Proof

## Overview

In PF-11, business authorization is decoupled from direct tenant lookup and centralized into `OrganizationAuthorizationService`. Operations on suppliers are gated by the organization permission matrix:

| Permission | OWNER | MEMBER |
|---|:---:|:---:|
| `supplier:read` | Yes | Yes |
| `supplier:create` | Yes | No (403 Forbidden) |
| `membership:invite` | Yes | No (403 Forbidden) |

## Implementation Structure

1. **Permission Check Inside Interactive Transaction:**
   - `PrismaSupplierRepository` delegates transaction execution to `OrganizationAuthorizationService.run(...)`:
     ```typescript
     return this.authorizationService.run(
       principal,
       organizationId,
       OrganizationPermission.SupplierCreate, // or SupplierRead
       async ({ transaction }) => {
         // business logic within verified tenant context
       }
     );
     ```
   - `OrganizationAuthorizationService` runs within an interactive tenant transaction:
     - Sets tenant context via `TenantAccessService.runInTenantTransaction`.
     - Validates that the principal is an active member of the target organization. If not found, throws `OrganizationNotFoundError` (HTTP 404).
     - Checks `roleHasPermission(membership.role, permission)`.
     - If the role does not have the required permission, throws `OrganizationPermissionDeniedError`.
     - `SuppliersController` catches `OrganizationPermissionDeniedError` and responds with:
       ```json
       {
         "statusCode": 403,
         "error": "Forbidden",
         "message": "Insufficient organization permission."
       }
       ```

2. **Automated Verification:**
   - In `apps/api/test/suppliers.e2e-spec.ts` (test 22, 23):
     - **Alice (OWNER):**
       - POST `/v1/organizations/:id/suppliers` -> HTTP 201 Created.
       - GET `/v1/organizations/:id/suppliers` -> HTTP 200 OK.
     - **Bob (MEMBER):**
       - POST `/v1/organizations/:id/suppliers` -> HTTP 403 Forbidden (`"Insufficient organization permission."`).
       - Zero suppliers created by Bob.
       - GET `/v1/organizations/:id/suppliers` -> HTTP 200 OK.
   - Also verified in `apps/api/test/organization-invitations.e2e-spec.ts` (tests 12, 13) and compiled smoke test (`scripts/api/smoke-compiled.mjs`).
