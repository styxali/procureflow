# PF-11 Red Phase (Initial Failures)

## Initial Test Baseline & Regressions

Prior to implementing the PF-11 authorization gateway and invitation infrastructure:

1. **Permission Matrix Absent:**
   - Attempting to check `OrganizationPermission` failed because neither `OrganizationPermission` enum, `roleHasPermission`, nor `OrganizationAuthorizationService` existed.
   - `PrismaSupplierRepository` delegated directly to `TenantAccessService`, allowing `MEMBER` users to create suppliers (returning 201 instead of 403).

2. **Invitation Endpoints Missing:**
   - `POST /v1/organizations/:organizationId/invitations` returned HTTP 404 Route Not Found.
   - `POST /v1/organization-invitations/accept` returned HTTP 404 Route Not Found.

3. **Database Schema Missing:**
   - Querying `organization_invitations` failed with PostgreSQL relation does not exist (`42P01`).
   - Attempting to insert a `MEMBER` membership for an invited user without existing OWNER privileges violated the check constraint in `can_insert_membership` (`42501`).

4. **Principal Missing Verified Email Context:**
   - `AuthenticatedPrincipal` only had `authIssuer`, `authSubject`, `email`, `displayName`, `preferredUsername`.
   - `emailVerified` was absent, preventing verified email enforcement.
