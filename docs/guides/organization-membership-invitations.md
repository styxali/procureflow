# Organization Membership Invitations and Authorization Guide

This guide details the architecture, operational contracts, and security boundaries governing ProcureFlow organization membership invitations and role authorization.

---

## 1. Security Model: Identity vs. Authorization

ProcureFlow enforces a strict separation between external authentication and internal organization authorization:

- **Authentication via OIDC:** An external OpenID Connect (OIDC) identity provider (such as Keycloak or Auth0) verifies user credentials and issues RS256-signed JWT access tokens. The token proves identity (`issuer`, `subject`, and verified `email`).
- **Authorization via Internal Membership:** External roles (`realm_access.roles`, `resource_access`, groups, or arbitrary claims) **never** confer business permissions. All organization capabilities are authorized exclusively by internal PostgreSQL `OrganizationMembership` records bound to the organization tenant context.

---

## 2. Organization Permission Matrix

ProcureFlow implements a static, coarse-grained permission model:

| Permission | OWNER | MEMBER | Operation Endpoint |
| :--- | :---: | :---: | :--- |
| `supplier:read` | **Allowed** | **Allowed** | `GET /v1/organizations/:organizationId/suppliers` |
| `supplier:create` | **Allowed** | **Denied (403)** | `POST /v1/organizations/:organizationId/suppliers` |
| `membership:invite` | **Allowed** | **Denied (403)** | `POST /v1/organizations/:organizationId/invitations` |

### Transaction-Local Enforcement
All organization operations execute through `OrganizationAuthorizationService`:
```typescript
await this.authorizationService.run(
  principal,
  organizationId,
  OrganizationPermission.SupplierCreate,
  async ({ transaction: tx, user, membership }) => {
    // Business operation inside tenant transaction with RLS
  },
);
```
If the caller lacks membership, a uniform HTTP 404 "Organization not found." is returned to resist tenant enumeration. If the caller holds membership but lacks the required permission, HTTP 403 Forbidden is returned with:
```json
{
  "statusCode": 403,
  "error": "Forbidden",
  "message": "Insufficient organization permission."
}
```

---

## 3. Invitation Creation

### Endpoint
`POST /v1/organizations/:organizationId/invitations`

### Headers
```http
Authorization: Bearer <owner-jwt>
Content-Type: application/json
```

### Request Body
```json
{
  "email": "bob@example.test"
}
```

### Input Validation
- `email`: Required string, trimmed, lowercase normalized, syntactically valid email, max 320 characters.
- Extraneous properties or requested roles/expirations are strictly rejected with HTTP 400 Bad Request.

### Token Generation & Storage
1. 32 random bytes generated using `crypto.randomBytes(32)` yielding 256 bits of cryptographic entropy.
2. Formatted as an unpadded 43-character Base64URL string (`[A-Za-z0-9_-]{43}`).
3. SHA-256 digest computed (`CHAR(64)` lowercase hex string).
4. Plaintext token returned **exactly once** in the creation response:
```json
{
  "id": "0191eb5a-3c22-7901-8fb5-03716d123456",
  "organizationId": "0191eb5a-3c22-7901-8fb5-03716d654321",
  "invitedEmail": "bob@example.test",
  "role": "MEMBER",
  "expiresAt": "2026-09-30T12:00:00.000Z",
  "token": "43-character-base64url-secret-token-here"
}
```
5. Invariant: Only `tokenHash` is persisted to PostgreSQL. The plaintext secret is never stored in the database, never logged, and never included in telemetry.

### Conflict Handling & Active Uniqueness
- Active invitations are constrained by a PostgreSQL partial unique index:
  ```sql
  CREATE UNIQUE INDEX "organization_invitations_active_email_key"
      ON "organization_invitations"("organization_id", lower("invited_email"))
      WHERE "accepted_at" IS NULL AND "revoked_at" IS NULL;
  ```
- Attempting to invite an email with an existing active invitation in the same organization returns HTTP 409 Conflict.
- An email may hold concurrent active invitations across different organizations.
- Expired active invitations are revoked automatically inside the interactive transaction before inserting a replacement invitation.

---

## 4. Invitation Acceptance

### Endpoint
`POST /v1/organization-invitations/accept`

### Headers
```http
Authorization: Bearer <invitee-jwt>
Content-Type: application/json
```

### Request Body
```json
{
  "token": "43-character-base64url-secret-token-here"
}
```

### Preconditions & Acceptance Workflow
1. **Token Syntax:** Validated by DTO for exact 43-character Base64URL alphabet. Malformed tokens fail immediately with HTTP 400.
2. **Verified Email Precondition:** Caller's OIDC access token must have `email_verified: true` and a non-empty `email` claim. If missing or unverified, the endpoint fails closed before database access.
3. **Row-Level Locking:** Inside an authenticated transaction (`runInAuthenticatedTransaction`), the invitation row is queried with `SELECT ... WHERE token_hash = $1 FOR UPDATE`.
4. **Validation:**
   - Invitation exists and is visible under invitee RLS (`invited_email` matches verified email).
   - `accepted_at IS NULL` (not already accepted).
   - `revoked_at IS NULL` (not revoked).
   - `expires_at > CURRENT_TIMESTAMP` (not expired).
   - Invitee's normalized verified email matches `lower(invited_email)`.
5. **Membership Creation:** `SET LOCAL app.current_invitation_id = invitation.id` authorizes the database security definer function `can_insert_membership` to insert a `MEMBER` record into `organization_memberships`.
6. **Resolution:** Invitation is updated with `accepted_at = NOW()` and `accepted_by_user_id = user.id`.
7. **Response (HTTP 201):**
```json
{
  "organizationId": "0191eb5a-3c22-7901-8fb5-03716d654321",
  "userId": "0191eb5a-3c22-7901-8fb5-03716d111111",
  "role": "MEMBER",
  "createdAt": "2026-09-23T14:30:00.000Z"
}
```

---

## 5. Anti-Enumeration 404 Guarantees

All invalid acceptance states return an identical HTTP 404 Not Found:
```json
{
  "statusCode": 404,
  "error": "Not Found",
  "message": "Organization invitation not found."
}
```
This uniform response prevents attackers from probing whether:
- An invitation token exists in the platform.
- An invitation has already been accepted or revoked.
- An invitation was issued to a specific email address.
- An invitation has expired.
