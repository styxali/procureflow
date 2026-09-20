// ==============================================================================
// AcceptInvitationService
// Orchestrates acceptance of organization invitations.
// Verifies caller has a verified email before querying persistence, hashes token,
// and delegates to atomic single-use repository acceptance.
// ==============================================================================

import { Inject, Injectable } from "@nestjs/common";
import { type AuthenticatedPrincipal } from "../../auth/authenticated-principal.js";
import { hashInvitationToken } from "../domain/invitation-token.js";
import { InvitationNotFoundError } from "../domain/invitation-not-found.error.js";
import { INVITATION_REPOSITORY, type InvitationRepository } from "./invitation.repository.js";

export interface AcceptInvitationCommand {
  token: string;
}

export interface AcceptInvitationResult {
  organizationId: string;
  userId: string;
  role: string;
  createdAt: Date;
}

@Injectable()
export class AcceptInvitationService {
  constructor(
    @Inject(INVITATION_REPOSITORY)
    private readonly invitationRepository: InvitationRepository,
  ) {}

  async execute(
    command: AcceptInvitationCommand,
    principal: AuthenticatedPrincipal,
  ): Promise<AcceptInvitationResult> {
    // Pre-condition: user must have a verified email matching the invitation.
    // If unverified or missing email, fail closed with generic InvitationNotFoundError
    // before touching persistence.
    if (!principal.email || principal.emailVerified !== true) {
      throw new InvitationNotFoundError();
    }

    const tokenHash = hashInvitationToken(command.token);
    return await this.invitationRepository.acceptInvitation(tokenHash, principal);
  }
}
