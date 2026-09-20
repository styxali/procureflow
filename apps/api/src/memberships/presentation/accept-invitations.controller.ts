// ==============================================================================
// AcceptInvitationsController
// HTTP controller handling POST /v1/organization-invitations/accept.
// Enforces JWT authentication, Base64URL token format validation, verified email
// precondition, atomic single-use acceptance, and enumeration-resistant 404 responses.
// ==============================================================================

import {
  Controller,
  Post,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
  NotFoundException,
} from "@nestjs/common";
import { JwtAuthGuard } from "../../auth/jwt-auth.guard.js";
import { CurrentPrincipal } from "../../auth/current-principal.decorator.js";
import { AuthenticatedPrincipal } from "../../auth/authenticated-principal.js";
import { AcceptInvitationService } from "../application/accept-invitation.service.js";
import { InvitationNotFoundError } from "../domain/invitation-not-found.error.js";
import { AcceptInvitationDto } from "./accept-invitation.dto.js";
import { toMembershipResponse, type MembershipResponse } from "./membership-response.dto.js";

@Controller({ path: "organization-invitations", version: "1" })
@UseGuards(JwtAuthGuard)
export class AcceptInvitationsController {
  constructor(private readonly acceptInvitationService: AcceptInvitationService) {}

  @Post("accept")
  @HttpCode(HttpStatus.CREATED)
  async accept(
    @Body() dto: AcceptInvitationDto,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ): Promise<MembershipResponse> {
    try {
      const result = await this.acceptInvitationService.execute(
        {
          token: dto.token,
        },
        principal,
      );

      return toMembershipResponse(result);
    } catch (error: unknown) {
      if (error instanceof InvitationNotFoundError) {
        throw new NotFoundException({
          statusCode: HttpStatus.NOT_FOUND,
          error: "Not Found",
          message: "Organization invitation not found.",
        });
      }

      throw error;
    }
  }
}
