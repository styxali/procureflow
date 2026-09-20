# PF-11 Substantial Authorization & Security Review Findings

## Review Scope & Methodology

A comprehensive security and authorization review was performed across the PF-11 implementation covering:
1. Cryptographic token generation, entropy, and exposure vectors.
2. PostgreSQL row-level security policies on `organization_invitations` and `organization_memberships`.
3. Anti-enumeration defenses and timing attack resistance.
4. Concurrency hazards and race conditions in invitation acceptance.
5. Interactive transaction boundary and lease leaking.
6. Role-based permission enforcement composition with tenant isolation.

---

## Findings & Classifications

### Finding 1: Security Definer Function Blocked by FORCE ROW LEVEL SECURITY (Severity: High)
- **Description:** When `FORCE ROW LEVEL SECURITY` was applied to `organization_invitations`, PostgreSQL enforced RLS policies even on table owner queries. The PostgreSQL security definer function `can_insert_membership` is owned by `procureflow_owner`. Because the original RLS policies were targeted strictly `TO procureflow_app`, queries within `can_insert_membership` saw zero rows in `organization_invitations`, causing all invitation acceptances to fail RLS check `invitation_unaccepted_unrevoked_unexpired`.
- **Root Cause:** Table owner was subject to RLS due to `FORCE ROW LEVEL SECURITY`, but was omitted from the role list of the select policy.
- **Resolution:** Updated the policy in migration `20260923000000_add_organization_invitations`:
  ```sql
  CREATE POLICY invitation_invitee_select_policy
      ON organization_invitations
      FOR SELECT
      TO procureflow_app, procureflow_owner
      USING (...);
  ```

### Finding 2: Unverified OIDC Email Acceptance Risk (Severity: High)
- **Description:** If an OIDC provider supplies an `email` claim without `email_verified: true`, an attacker could register an unverified email on an external identity provider matching a pending invitation email and claim organization access.
- **Resolution:**
  - Extended `AuthenticatedPrincipal` to require `emailVerified: boolean`.
  - In `JwtStrategy`, extracted `email_verified === true` strictly; all other values, missing fields, or non-boolean types resolve to `false`.
  - In `AuthenticatedTransactionHelper`, only set `app.current_verified_email` when `principal.emailVerified === true`.
  - In `AcceptInvitationService`, validated `principal.emailVerified === true` before attempting row lookup, returning identical HTTP 404 on failure.

### Finding 3: Active Invitation Enumeration via Different HTTP Statuses (Severity: Medium)
- **Description:** If invitation acceptance returned HTTP 400 for expired tokens, HTTP 409 for already accepted tokens, HTTP 403 for email mismatches, and HTTP 404 for nonexistent tokens, an attacker could probe token validity and state transitions.
- **Resolution:**
  - Unified all invalid acceptance states (nonexistent token, expired token, revoked token, already accepted token, unverified email, mismatched email) behind a uniform `InvitationNotFoundError` throwing HTTP 404 (`"Organization invitation not found."`).

### Finding 4: Race Condition on Concurrent Acceptance with Duplicate Memberships (Severity: Medium)
- **Description:** Two concurrent acceptance requests for the same token could both observe `accepted_at IS NULL` if simple `SELECT` was used, leading to duplicate `OrganizationMembership` records.
- **Resolution:**
  - Used `SELECT ... FOR UPDATE` row-level locking on the `organization_invitations` table inside the interactive transaction before evaluating row state or setting `app.current_invitation_id`.
  - Automated concurrency test in `organization-invitations.e2e-spec.ts` verifies that concurrent attempts result in sorted statuses `[201, 404]` with exactly 1 membership created.

### Finding 5: Keycloak Initial JWKS Request Latency Timeout in Smoke Test (Severity: Low)
- **Description:** The compiled smoke test script had a 2000ms HTTP timeout. The first authenticated request to the compiled NestJS API triggered a JWKS fetch from Keycloak, occasionally exceeding 2000ms and timing out.
- **Resolution:**
  - Increased `timeoutMs` to 10000ms for authenticated requests in `scripts/api/smoke-compiled.mjs`.
