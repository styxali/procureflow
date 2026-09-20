// ==============================================================================
// OrganizationsController
// HTTP controller handling /v1/organizations endpoints.
// ==============================================================================

import {
  Body,
  ConflictException,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from "@nestjs/common";
import { CreateOrganizationService } from "../application/create-organization.service.js";
import { OrganizationSlugConflictError } from "../domain/organization-slug-conflict.error.js";
import { CreateOrganizationDto } from "./create-organization.dto.js";
import { toOrganizationResponse, type OrganizationResponse } from "./organization-response.dto.js";
import { JwtAuthGuard } from "../../auth/jwt-auth.guard.js";
import { CurrentPrincipal } from "../../auth/current-principal.decorator.js";
import { AuthenticatedPrincipal } from "../../auth/authenticated-principal.js";

@Controller({ path: "organizations", version: "1" })
export class OrganizationsController {
  constructor(private readonly createOrganizationService: CreateOrganizationService) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Body() dto: CreateOrganizationDto,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ): Promise<OrganizationResponse> {
    try {
      const organization = await this.createOrganizationService.execute(
        {
          slug: dto.slug,
          name: dto.name,
        },
        principal,
      );

      return toOrganizationResponse(organization);
    } catch (error: unknown) {
      if (error instanceof OrganizationSlugConflictError) {
        throw new ConflictException({
          statusCode: HttpStatus.CONFLICT,
          message: `Organization slug '${error.slug}' is already in use`,
          error: "Conflict",
        });
      }

      throw error;
    }
  }
}
