# PF-11 Implementation Notes

## Architecture & Component Design

### 1. Authorization Module (`apps/api/src/authorization/`)
- **Domain:**
  - `OrganizationPermission`: Enum defining `SupplierRead = "supplier:read"`, `SupplierCreate = "supplier:create"`, `MembershipInvite = "membership:invite"`.
  - `roleHasPermission(role, permission)`: Pure function mapping `OWNER` to all permissions and `MEMBER` exclusively to `SupplierRead`.
  - `OrganizationPermissionDeniedError`: Domain error mapping to HTTP 403 Forbidden with payload `{"statusCode": 403, "error": "Forbidden", "message": "Insufficient organization permission."}`.
- **Application:**
  - `OrganizationAuthorizationService`: Composes with `TenantAccessService.run()`. Inside the same interactive transaction, after tenant context is set and membership is resolved, checks `roleHasPermission(membership.role, permission)`. If unauthorized, throws `OrganizationPermissionDeniedError`.

### 2. Memberships Module (`apps/api/src/memberships/`)
- **Domain:**
  - `OrganizationInvitation`: Domain entity representing invitation state.
  - `invitation-token.ts`: High-entropy generator (`crypto.randomBytes(32).toString('base64url')`), SHA-256 digest computation (`crypto.createHash('sha256')`), and format validator.
  - `InvitationConflictError`: Thrown on duplicate active invitations for the same email in the organization.
  - `InvitationNotFoundError`: Uniform error for all invalid invitation states (missing, expired, revoked, already accepted, unverified/mismatched email).
- **Application:**
  - `CreateInvitationService`: Normalizes email to trimmed lowercase, generates 43-char token and hash, calls repository inside authorization transaction (requiring `MembershipInvite`), and returns plaintext token once.
  - `AcceptInvitationService`: Asserts `principal.emailVerified === true` before persistence query, hashes token, and delegates to repository single-use acceptance.
- **Infrastructure:**
  - `PrismaInvitationRepository`:
    - `createInvitation`: In transaction, revokes matching expired active invitations for same email and organization, inserts new invitation with `tokenHash`, maps partial index violation to `InvitationConflictError`.
    - `acceptInvitation`: In authenticated transaction, locks row with `FOR UPDATE`. If absent, expired, revoked, already accepted, or email mismatched, throws `InvitationNotFoundError`. Sets `app.current_invitation_id`, creates `MEMBER` membership, marks `accepted_at` and `accepted_by_user_id`.
- **Presentation:**
  - `OrganizationInvitationsController` at `POST /v1/organizations/:organizationId/invitations`
  - `AcceptInvitationsController` at `POST /v1/organization-invitations/accept`
  - Strict class-validator DTOs with whitelist and forbidNonWhitelisted.
