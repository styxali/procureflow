# PF-11 Permission Matrix Proof

## Exact Permission Matrix

ProcureFlow enforces an immutable, coarse-grained organization permission matrix:

| Permission | OWNER | MEMBER | Verification Method |
| :--- | :---: | :---: | :--- |
| `supplier:read` | **Allowed (200)** | **Allowed (200)** | `GET /v1/organizations/:id/suppliers` |
| `supplier:create` | **Allowed (201)** | **Denied (403)** | `POST /v1/organizations/:id/suppliers` |
| `membership:invite` | **Allowed (201)** | **Denied (403)** | `POST /v1/organizations/:id/invitations` |

## Proof of Enforcement

1. **Pure Domain Logic:**
   - Evaluated in `apps/api/src/authorization/domain/organization-permission.ts`:
     ```typescript
     export function roleHasPermission(
       role: OrganizationRole | string,
       permission: OrganizationPermission,
     ): boolean {
       switch (role) {
         case OrganizationRole.OWNER:
         case "OWNER":
           return true;
         case OrganizationRole.MEMBER:
         case "MEMBER":
           return permission === OrganizationPermission.SupplierRead;
         default:
           return false;
       }
     }
     ```
   - Validated across all roles and permissions in `organization-permission.spec.ts`.

2. **In-Transaction Boundary:**
   - `OrganizationAuthorizationService` runs inside the interactive transaction established by `TenantAccessService`:
     - Checks `roleHasPermission(membership.role, permission)`.
     - Throws `OrganizationPermissionDeniedError` if false.
     - Never allows route-only authorization; operations share the verified tenant context.

3. **HTTP Contract:**
   - When denied, controllers throw `ForbiddenException` returning:
     ```json
     {
       "statusCode": 403,
       "error": "Forbidden",
       "message": "Insufficient organization permission."
     }
     ```
   - Proved in `apps/api/test/suppliers.e2e-spec.ts` (test 22) and `apps/api/test/organization-invitations.e2e-spec.ts` (tests 11, 12, 13).
