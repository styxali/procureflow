# PF-11 Single-Use Invitation Acceptance Proof

## Overview

Organization invitations are strictly single-use credentials. Once an invitation is claimed and accepted by the intended recipient, its state transitions to accepted and all subsequent acceptance attempts using the same token must fail with a generic HTTP 404 (`"Organization invitation not found."`).

## Implementation Verification

1. **Row Lock & State Transition:**
   - In `apps/api/src/memberships/infrastructure/prisma-invitation.repository.ts`, `findActiveForAcceptanceByTokenHash` locks the candidate invitation row using `SELECT ... FOR UPDATE`:
     ```sql
     SELECT id, organization_id, invited_email, role, expires_at, accepted_at, revoked_at
     FROM organization_invitations
     WHERE token_hash = $1
     FOR UPDATE
     ```
   - The repository immediately checks:
     - `acceptedAt !== null`: Invitation already used -> throws `InvitationNotFoundError`.
     - `revokedAt !== null`: Invitation revoked -> throws `InvitationNotFoundError`.
     - `expiresAt <= now`: Invitation expired -> throws `InvitationNotFoundError`.
     - `invitedEmail.toLowerCase() !== normalizedVerifiedEmail`: Invitee mismatch -> throws `InvitationNotFoundError`.

2. **Atomic Acceptance & Membership Creation:**
   - Within the same interactive transaction:
     - Sets transaction-local `app.current_invitation_id = row.id`.
     - Creates the `OrganizationMembership` with `role = MEMBER`.
     - Updates the invitation row with `accepted_at = clock.now()` and `accepted_by_user_id = principal.userId`.

3. **Subsequent Acceptance Attempt (Repeat Token):**
   - When a token is submitted a second time:
     - The row is located and locked `FOR UPDATE`.
     - Because `accepted_at IS NOT NULL`, the condition fails immediately and `InvitationNotFoundError` is thrown.
     - Controller maps this to HTTP 404 (`"Organization invitation not found."`).
   - Verified in `apps/api/test/organization-invitations.e2e-spec.ts` (test 9):
     ```typescript
     // Second acceptance with the same token
     const secondAccept = await request(app.getHttpServer())
       .post("/v1/organization-invitations/accept")
       .set("Authorization", `Bearer ${bobAccessToken}`)
       .send({ token: bobTokenSecret });
     expect(secondAccept.status).toBe(404);
     expect(secondAccept.body.message).toBe("Organization invitation not found.");
     ```
