// ==============================================================================
// CreateInvitationService
// Orchestrates creation of organization invitations.
// Generates high-entropy Base64URL plaintext token, computes SHA-256 hash,
// persists invitation record with hash only, and returns plaintext token once.
// ==============================================================================

import { Inject, Injectable } from "@nestjs/common";
import { type AuthenticatedPrincipal } from "../../auth/authenticated-principal.js";
import { generateInvitationToken } from "../domain/invitation-token.js";
import { INVITATION_REPOSITORY, type InvitationRepository } from "./invitation.repository.js";

export interface CreateInvitationCommand {
  organizationId: string;
  email: string;
}

export interface CreateInvitationResult {
  id: string;
  organizationId: string;
  invitedEmail: string;
  role: string;
  expiresAt: Date;
  token: string;
}

@Injectable()
export class CreateInvitationService {
  constructor(
    @Inject(INVITATION_REPOSITORY)
    private readonly invitationRepository: InvitationRepository,
  ) {}

  async execute(
    command: CreateInvitationCommand,
    principal: AuthenticatedPrincipal,
  ): Promise<CreateInvitationResult> {
    const normalizedEmail = command.email.trim().toLowerCase();
    const { token, tokenHash, expiresAt } = generateInvitationToken();

    const created = await this.invitationRepository.createInvitation(
      {
        organizationId: command.organizationId,
        invitedEmail: normalizedEmail,
        tokenHash,
        expiresAt,
      },
      principal,
    );

    return {
      id: created.id,
      organizationId: created.organizationId,
      invitedEmail: created.invitedEmail,
      role: created.role,
      expiresAt: created.expiresAt,
      token,
    };
  }
}
