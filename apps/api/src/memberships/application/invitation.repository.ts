// ==============================================================================
// InvitationRepository Port
// Defines the persistence contracts for invitation management and acceptance.
// ==============================================================================

import { type AuthenticatedPrincipal } from "../../auth/authenticated-principal.js";

export const INVITATION_REPOSITORY = Symbol("INVITATION_REPOSITORY");

export interface CreateInvitationPersistenceParams {
  organizationId: string;
  invitedEmail: string;
  tokenHash: string;
  expiresAt: Date;
}

export interface CreatedInvitationPersistenceResult {
  id: string;
  organizationId: string;
  invitedEmail: string;
  role: string;
  expiresAt: Date;
}

export interface AcceptedInvitationPersistenceResult {
  organizationId: string;
  userId: string;
  role: string;
  createdAt: Date;
}

export interface InvitationRepository {
  createInvitation(
    params: CreateInvitationPersistenceParams,
    principal: AuthenticatedPrincipal,
  ): Promise<CreatedInvitationPersistenceResult>;

  acceptInvitation(
    tokenHash: string,
    principal: AuthenticatedPrincipal,
  ): Promise<AcceptedInvitationPersistenceResult>;
}
