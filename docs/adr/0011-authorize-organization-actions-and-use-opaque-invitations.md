# ADR 0011: Authorize Organization Actions and Use Opaque Invitations

**Status:** Accepted
**Date:** 2026-09-23
**Decision Owner:** Ali (@styxali)

---

## Context

As ProcureFlow scales multi-tenant collaboration, organizations require the ability to invite new members and delegate organization actions based on granular internal permissions.

Prior milestones established:
1. **PF-08:** PostgreSQL 18 Row-Level Security (RLS) with dual-pool architecture and restricted `procureflow_app` role.
2. **PF-09:** OIDC authentication resolving external token claims (`iss`, `sub`) into internal `User` records and `OrganizationMembership` bindings.
3. **PF-10:** Authenticated Supplier APIs with anti-enumeration 404 boundaries and tenant resolution before persistence.

In PF-10, any organization member could perform all supplier operations. In PF-11, ProcureFlow introduces the foundational organization-access lifecycle and explicit organization authorization:
- External OIDC tokens prove identity, but **never** confer business permissions directly. External claims such as Keycloak realm roles (`realm_access`), resource roles (`resource_access`), groups, or arbitrary JWT attributes must not dictate ProcureFlow business authority.
- ProcureFlow business operations are authorized exclusively by internal PostgreSQL `OrganizationMembership` records within the verified tenant context.
- Inviting new members requires an invitation lifecycle that provides high entropy, single-use guarantees, zero plaintext persistence, strict email verification, and complete resistance to enumeration attacks.

---

## Decision

### 1. External Identity vs. Internal Authorization
- **OIDC Proves Identity Only:** Validated access tokens establish identity (`issuer`, `subject`, and verified `email`).
- **Internal PostgreSQL Authorizes Operations:** Business permissions derive entirely from internal `OrganizationMembership` records. Claims such as `realm_access`, `resource_access`, headers, or request body role fields are strictly ignored for business authorization.

### 2. Exact Permission Matrix
ProcureFlow defines a minimal, static permission model without custom roles, ABAC, wildcards, or dynamic policy persistence:

| Permission | OWNER | MEMBER |
| :--- | :---: | :---: |
| `supplier:read` | Yes | Yes |
| `supplier:create` | Yes | No |
| `membership:invite` | Yes | No |

### 3. Transaction-Local Permission Boundary (`OrganizationAuthorizationService`)
Authorization checks must compose with `TenantAccessService` inside the **same interactive transaction**:
1. Resolve authenticated internal user.
2. Verify `OrganizationMembership` for `(organizationId, user.id)`.
3. Establish transaction-local tenant context (`SET LOCAL app.current_organization_id = ...`).
4. Evaluate `roleHasPermission(membership.role, requiredPermission)` inside the transaction.
5. If permission is denied, throw `OrganizationPermissionDeniedError` (mapping to HTTP 403 Forbidden).
6. If membership is absent, preserve the uniform HTTP 404 "Organization not found." response.
7. Execute protected business operation with verified tenant client.

### 4. Opaque 256-Bit Invitation Tokens & Hash-Only Storage
- Plaintext invitation tokens are generated as 32 cryptographically random bytes (`crypto.randomBytes(32)`), formatted as a 43-character Base64URL string (256 bits of entropy).
- Plaintext tokens are **never persisted**, **never logged**, and returned to the caller exactly once in the HTTP 201 response during creation.
- Only the SHA-256 digest (64 lowercase hex characters) is stored in the database (`token_hash CHAR(64) UNIQUE`).
- Invitations have a strict 7-day lifetime (`expires_at = NOW() + 7 days`).
- Invited role is strictly invariant: `role = 'MEMBER'`. Callers cannot request `OWNER` or other roles.

### 5. Active Invitation Uniqueness & Replacement
- A PostgreSQL partial unique index ensures only one active invitation per email per organization:
  ```sql
  CREATE UNIQUE INDEX "organization_invitations_active_email_key"
      ON "organization_invitations"("organization_id", lower("invited_email"))
      WHERE "accepted_at" IS NULL AND "revoked_at" IS NULL;
  ```
- When creating a new invitation, any expired active invitation for the same normalized email and organization is revoked inside the transaction before insertion.
- Violations of the active invitation constraint map exclusively to HTTP 409 Conflict.
- The same email can be concurrently invited to distinct organizations without conflict.

### 6. Atomic Single-Use Acceptance with Row Locking (`FOR UPDATE`)
- Acceptance requires an authenticated principal with `emailVerified === true` where `lower(principal.email) === lower(invitation.invited_email)`.
- The acceptance endpoint uses `runInAuthenticatedTransaction` (not `TenantAccessService`, as the invitee is not yet a member).
- The invitation row is selected using `SELECT ... WHERE token_hash = $1 FOR UPDATE`.
- Concurrent acceptance requests on the same token serialize on the row lock: the first transaction marks `accepted_at = NOW()` and inserts `OrganizationMembership`, while the second transaction reads `accepted_at IS NOT NULL` and fails closed.
- Concurrent acceptance guarantees sorted responses: `[201, 404]`, exactly 1 membership created, and exactly 1 accepted invitation recorded.

### 7. Anti-Enumeration 404 Uniformity
To prevent attackers from discovering valid tokens, invitation states, expiration dates, or recipient emails, all invalid acceptance scenarios return an identical HTTP 404 response:
```json
{
  "statusCode": 404,
  "error": "Not Found",
  "message": "Organization invitation not found."
}
```
This uniform response covers: unknown token, expired invitation, already accepted invitation, revoked invitation, mismatched email, unverified email, or missing email claim.

### 8. Row-Level Security (RLS) Policies
Row-Level Security is enabled and forced on `organization_invitations`:
- Restricted runtime role `procureflow_app` is granted `SELECT`, `INSERT`, `UPDATE` (strictly `NO DELETE`).
- Owner policies restrict management to users holding `OWNER` membership in the organization.
- Invitee policies restrict claim visibility to rows matching `lower(invited_email) = lower(app.current_verified_email)`.
- `can_insert_membership` security definer function authorizes `MEMBER` membership creation only when `app.current_invitation_id` matches a valid, unaccepted, unrevoked, unexpired invitation for the current verified email and user.

---

## Consequences

### Positive
- Strict separation of concerns: OIDC identifies, ProcureFlow PostgreSQL memberships authorize.
- Tokens cannot be leaked from database compromise or database dumps because only irreversible SHA-256 hashes are stored.
- Row-level locking guarantees race-free, single-use acceptance semantics.
- Uniform HTTP 404 responses eliminate existence oracles.
- RLS enforces data isolation at the database layer independently of application code.

### Negative / Trade-offs
- Inviting users requires the invited email to match the verified email in their OIDC provider identity.
- Expired invitations require explicit replacement rather than silent in-place modification.
