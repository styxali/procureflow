# PF-11 Problem Statement & Architectural Scope (Issue)

## Context & Requirements
Multi-tenant collaboration requires a secure mechanism for organization owners to invite collaborators and control their operational privileges:

1. **Permission Matrix Enforcement:**
   - ProcureFlow requires an explicit permission matrix distinguishing `OWNER` from `MEMBER`:
     - `supplier:read`: OWNER (Yes), MEMBER (Yes)
     - `supplier:create`: OWNER (Yes), MEMBER (No -> 403 Forbidden)
     - `membership:invite`: OWNER (Yes), MEMBER (No -> 403 Forbidden)
   - Permission checks must compose with `TenantAccessService` inside the same interactive transaction.

2. **Secure Invitation Lifecycle:**
   - Owners must be able to invite users by email (`POST /v1/organizations/:id/invitations`).
   - Plaintext tokens must be generated using high-entropy cryptographic randomness (256-bit, 43 Base64URL chars) and returned exactly once to the owner.
   - The database must persist only the SHA-256 digest (`token_hash CHAR(64)`), never the plaintext token.
   - Invitations must expire after 7 days and only permit the `MEMBER` role.

3. **Secure Acceptance & Single-Use Semantics:**
   - Users accept invitations via `POST /v1/organization-invitations/accept` with the 43-character token.
   - Precondition: Caller must authenticate via OIDC and possess a verified email (`email_verified: true`) matching the invitation email.
   - Acceptance must execute row-level locking (`FOR UPDATE`) to serialize concurrent attempts, ensuring atomic single-use (`[201, 404]`).

4. **Anti-Enumeration 404 Security:**
   - All invalid acceptance scenarios (missing, expired, accepted, revoked, unverified, or mismatched email) must return an identical HTTP 404 response without leaking existence or state.

5. **Out of Scope (Preserved Invariants):**
   - No external email delivery service or provider dependencies.
   - No invitation listing, revocation, or member deletion endpoints.
   - No role modification or audit outbox systems.
