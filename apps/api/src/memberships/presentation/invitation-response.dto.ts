// ==============================================================================
// InvitationResponseDto
// Explicit response contract for POST /v1/organizations/:organizationId/invitations.
// Invariant: Never exposes internal tokenHash, creator IDs, acceptor IDs, revokedAt,
// or raw persistence records. Exposes plaintext token exactly once upon creation.
// ==============================================================================

import { type CreateInvitationResult } from "../application/create-invitation.service.js";

export interface InvitationResponse {
  readonly id: string;
  readonly organizationId: string;
  readonly invitedEmail: string;
  readonly role: string;
  readonly expiresAt: string;
  readonly token: string;
}

export function toInvitationResponse(result: CreateInvitationResult): InvitationResponse {
  return {
    id: result.id,
    organizationId: result.organizationId,
    invitedEmail: result.invitedEmail,
    role: result.role,
    expiresAt: result.expiresAt.toISOString(),
    token: result.token,
  };
}
