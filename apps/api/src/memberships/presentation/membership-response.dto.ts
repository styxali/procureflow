// ==============================================================================
// MembershipResponseDto
// Explicit response contract for POST /v1/organization-invitations/accept.
// Invariant: Never exposes internal tokenHash, creator IDs, acceptor IDs, or raw
// persistence records.
// ==============================================================================

import { type AcceptInvitationResult } from "../application/accept-invitation.service.js";

export interface MembershipResponse {
  readonly organizationId: string;
  readonly userId: string;
  readonly role: string;
  readonly createdAt: string;
}

export function toMembershipResponse(result: AcceptInvitationResult): MembershipResponse {
  return {
    organizationId: result.organizationId,
    userId: result.userId,
    role: result.role,
    createdAt: result.createdAt.toISOString(),
  };
}
