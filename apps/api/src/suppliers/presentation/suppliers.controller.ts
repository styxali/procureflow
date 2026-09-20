// ==============================================================================
// SuppliersController
// HTTP controller handling /v1/organizations/:organizationId/suppliers endpoints.
// Enforces JWT authentication, UUIDv7 route validation, TenantAccessService resolution,
// and consistent 404 responses for missing/inaccessible organizations.
// ==============================================================================

import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
  ConflictException,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from "@nestjs/common";
import { JwtAuthGuard } from "../../auth/jwt-auth.guard.js";
import { CurrentPrincipal } from "../../auth/current-principal.decorator.js";
import { AuthenticatedPrincipal } from "../../auth/authenticated-principal.js";
import { CreateSupplierService } from "../application/create-supplier.service.js";
import { ListSuppliersService } from "../application/list-suppliers.service.js";
import { SupplierCodeConflictError } from "../domain/supplier-code-conflict.error.js";
import { OrganizationAccessDeniedError } from "../domain/organization-access-denied.error.js";
import { OrganizationPermissionDeniedError } from "../../authorization/domain/organization-permission-denied.error.js";
import {
  decodeSupplierCursor,
  encodeSupplierCursor,
  type SupplierCursorPayload,
} from "../infrastructure/supplier-cursor.codec.js";
import { CreateSupplierDto } from "./create-supplier.dto.js";
import { ListSuppliersQueryDto } from "./list-suppliers-query.dto.js";
import {
  toSupplierResponse,
  toListSuppliersResponse,
  type SupplierResponse,
  type ListSuppliersResponse,
} from "./supplier-response.dto.js";

@Controller({ path: "organizations/:organizationId/suppliers", version: "1" })
@UseGuards(JwtAuthGuard)
export class SuppliersController {
  constructor(
    private readonly createSupplierService: CreateSupplierService,
    private readonly listSuppliersService: ListSuppliersService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Body() dto: CreateSupplierDto,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ): Promise<SupplierResponse> {
    try {
      const supplier = await this.createSupplierService.execute(
        {
          organizationId,
          code: dto.code,
          name: dto.name,
        },
        principal,
      );

      return toSupplierResponse(supplier);
    } catch (error: unknown) {
      if (error instanceof SupplierCodeConflictError) {
        throw new ConflictException({
          statusCode: HttpStatus.CONFLICT,
          error: "Conflict",
          message: "Supplier code already exists.",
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

  @Get()
  async list(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Query() query: ListSuppliersQueryDto,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ): Promise<ListSuppliersResponse> {
    let decodedCursor: SupplierCursorPayload | null = null;
    if (query.cursor) {
      try {
        decodedCursor = decodeSupplierCursor(query.cursor, organizationId);
      } catch {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          error: "Bad Request",
          message: "Invalid supplier cursor.",
        });
      }
    }

    try {
      const result = await this.listSuppliersService.execute(
        {
          organizationId,
          limit: query.limit,
          cursor: decodedCursor ? { code: decodedCursor.code } : null,
        },
        principal,
      );

      const nextCursor = result.nextCursorCode
        ? encodeSupplierCursor({
            version: 1,
            organizationId,
            code: result.nextCursorCode,
          })
        : null;

      return toListSuppliersResponse(result.items, nextCursor);
    } catch (error: unknown) {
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
