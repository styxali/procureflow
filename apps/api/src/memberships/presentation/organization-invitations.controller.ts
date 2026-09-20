// ==============================================================================
// OrganizationInvitationsController
// HTTP controller handling POST /v1/organizations/:organizationId/invitations.
// Enforces JWT authentication, UUID route validation, organization authorization
// (requiring MembershipInvite permission), and returns generated plaintext token once.
// ==============================================================================

import {
  Controller,
  Post,
  Body,
  Param,
  UseGuards,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
  ConflictException,
  NotFoundException,
  ForbiddenException,
} from "@nestjs/common";
import { JwtAuthGuard } from "../../auth/jwt-auth.guard.js";
import { CurrentPrincipal } from "../../auth/current-principal.decorator.js";
import { AuthenticatedPrincipal } from "../../auth/authenticated-principal.js";
import { OrganizationPermissionDeniedError } from "../../authorization/domain/organization-permission-denied.error.js";
import { CreateInvitationService } from "../application/create-invitation.service.js";
import { OrganizationAccessDeniedError } from "../domain/organization-access-denied.error.js";
import { InvitationConflictError } from "../domain/invitation-conflict.error.js";
import { CreateInvitationDto } from "./create-invitation.dto.js";
import { toInvitationResponse, type InvitationResponse } from "./invitation-response.dto.js";

@Controller({ path: "organizations/:organizationId/invitations", version: "1" })
@UseGuards(JwtAuthGuard)
export class OrganizationInvitationsController {
  constructor(private readonly createInvitationService: CreateInvitationService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Body() dto: CreateInvitationDto,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ): Promise<InvitationResponse> {
    try {
      const result = await this.createInvitationService.execute(
        {
          organizationId,
          email: dto.email,
        },
        principal,
      );

      return toInvitationResponse(result);
    } catch (error: unknown) {
      if (error instanceof InvitationConflictError) {
        throw new ConflictException({
          statusCode: HttpStatus.CONFLICT,
          error: "Conflict",
          message: "Active invitation already exists for this email.",
        });
      }

      if (error instanceof OrganizationPermissionDeniedError) {
        throw new ForbiddenException({
          statusCode: HttpStatus.FORBIDDEN,
          error: "Forbidden",
          message: "Insufficient organization permission.",
        });
      }

      if (error instanceof OrganizationAccessDeniedError) {
        throw new NotFoundException({
          statusCode: HttpStatus.NOT_FOUND,
          error: "Not Found",
          message: "Organization not found.",
        });
      }

      throw error;
    }
  }
}
