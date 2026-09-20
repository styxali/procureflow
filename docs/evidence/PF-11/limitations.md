# PF-11 Explicit Scope Boundaries & Limitations

## Intentional Limitations & Exclusions

In accordance with enterprise architecture boundaries and the canonical outcome specification for PF-11, the following features are explicitly out of scope:

1. **Email Delivery / Outbox System:**
   - No email transport service (SES, SendGrid, SMTP) or outbox worker is implemented.
   - The plaintext invitation token is returned once in the HTTP 201 response for the calling application/caller to deliver or manage.

2. **Invitation Management Endpoints:**
   - No `GET /v1/organizations/:id/invitations` (listing invitations) endpoint.
   - No `DELETE /v1/organizations/:id/invitations/:id` (manual revocation) endpoint.
   - Active invitations can only be revoked implicitly when a new invitation is created for the same email after expiration.

3. **Member Management & Role Mutations:**
   - No member removal (`DELETE /v1/organizations/:id/members/:id`) endpoint.
   - No role modification (`PATCH /v1/organizations/:id/members/:id`) endpoint.
   - All invitations strictly create `MEMBER` roles. `OWNER` role is reserved for organization creators during bootstrap.

4. **Complex Authorization Policies (ABAC / Policy DSL / Dynamic Roles):**
   - The permission matrix is intentionally minimal and static:
     - `OWNER`: `supplier:read`, `supplier:create`, `membership:invite`
     - `MEMBER`: `supplier:read`
   - No custom roles, dynamic permissions, or wildcard permission schemes.

5. **JWT Role Claims:**
   - ProcureFlow internal authorization ignores any roles or groups present in OIDC tokens. Business authorization derives strictly from internal database `OrganizationMembership` records.
