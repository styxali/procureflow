// ==============================================================================
// SuppliersController
// HTTP controller handling /v1/organizations/:organizationId/suppliers endpoints.
// Enforces JWT authentication, UUIDv7 route validation, TenantAccessService resolution,
// and consistent 404 responses for missing/inaccessible organizations.
// POST requires a valid UUIDv4 Idempotency-Key header.
// ==============================================================================

import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Query,
  Headers,
  UseGuards,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
  ConflictException,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  PreconditionFailedException,
  HttpException,
  Patch,
  Res,
} from "@nestjs/common";
import { JwtAuthGuard } from "../../auth/jwt-auth.guard.js";
import { CurrentPrincipal } from "../../auth/current-principal.decorator.js";
import { AuthenticatedPrincipal } from "../../auth/authenticated-principal.js";
import { CreateSupplierService } from "../application/create-supplier.service.js";
import { UpdateSupplierService } from "../application/update-supplier.service.js";
import { ListSuppliersService } from "../application/list-suppliers.service.js";
import { SupplierCodeConflictError } from "../domain/supplier-code-conflict.error.js";
import { OrganizationAccessDeniedError } from "../domain/organization-access-denied.error.js";
import { ConcurrencyConflictError } from "../domain/concurrency-conflict.error.js";
import { OrganizationPermissionDeniedError } from "../../authorization/domain/organization-permission-denied.error.js";
import { IdempotencyKeyConflictError } from "../../idempotency/domain/idempotency-key-conflict.error.js";
import {
  decodeSupplierCursor,
  encodeSupplierCursor,
  type SupplierCursorPayload,
} from "../infrastructure/supplier-cursor.codec.js";
import { CreateSupplierDto } from "./create-supplier.dto.js";
import { UpdateSupplierDto } from "./update-supplier.dto.js";
import { ListSuppliersQueryDto } from "./list-suppliers-query.dto.js";
import {
  toSupplierResponse,
  toListSuppliersResponse,
  type SupplierResponse,
  type ListSuppliersResponse,
} from "./supplier-response.dto.js";
import { type UpdateSupplierParams } from "../application/supplier.repository.js";

const UUID_V4_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const STRONG_QUOTED_VERSION_ETAG_REGEX = /^"([1-9][0-9]*)"$/;

interface HeaderWritableResponse {
  setHeader(name: string, value: string): void;
}

function parseIfMatchExpectedVersion(ifMatch?: string): number {
  if (!ifMatch || ifMatch.trim().length === 0) {
    throw new HttpException(
      "If-Match header is required. Provide the expected supplier version for optimistic concurrency control.",
      HttpStatus.PRECONDITION_REQUIRED,
    );
  }

  const trimmedIfMatch = ifMatch.trim();
  const match = STRONG_QUOTED_VERSION_ETAG_REGEX.exec(trimmedIfMatch);
  if (!match || !match[1]) {
    throw new BadRequestException({
      statusCode: HttpStatus.BAD_REQUEST,
      error: "Bad Request",
      message: 'If-Match header must be a strong quoted positive integer ETag (for example: "1").',
    });
  }

  const expectedVersion = Number(match[1]);
  if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 1) {
    throw new BadRequestException({
      statusCode: HttpStatus.BAD_REQUEST,
      error: "Bad Request",
      message: 'If-Match header must be a strong quoted positive integer ETag (for example: "1").',
    });
  }

  return expectedVersion;
}

@Controller({ path: "organizations/:organizationId/suppliers", version: "1" })
@UseGuards(JwtAuthGuard)
export class SuppliersController {
  constructor(
    private readonly createSupplierService: CreateSupplierService,
    private readonly updateSupplierService: UpdateSupplierService,
    private readonly listSuppliersService: ListSuppliersService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Body() dto: CreateSupplierDto,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Headers("idempotency-key") idempotencyKey?: string,
  ): Promise<SupplierResponse> {
    if (!idempotencyKey || idempotencyKey.trim().length === 0) {
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        error: "Bad Request",
        message: "Idempotency-Key header is required.",
      });
    }

    const trimmedKey = idempotencyKey.trim();
    if (!UUID_V4_REGEX.test(trimmedKey)) {
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        error: "Bad Request",
        message: "Idempotency-Key header must be a valid UUIDv4.",
      });
    }

    try {
      const supplier = await this.createSupplierService.execute(
        {
          organizationId,
          code: dto.code,
          name: dto.name,
          idempotencyKey: trimmedKey,
        },
        principal,
      );

      return toSupplierResponse(supplier);
    } catch (error: unknown) {
      if (error instanceof IdempotencyKeyConflictError) {
        throw new ConflictException({
          statusCode: HttpStatus.CONFLICT,
          error: "Conflict",
          message: "Idempotency key was already used for a different request.",
        });
      }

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

  @Patch(":supplierId")
  @HttpCode(HttpStatus.OK)
  async update(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("supplierId", new ParseUUIDPipe()) supplierId: string,
    @Body() dto: UpdateSupplierDto,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Res({ passthrough: true }) response: HeaderWritableResponse,
    @Headers("if-match") ifMatch?: string,
    @Headers("idempotency-key") idempotencyKey?: string,
  ): Promise<SupplierResponse> {
    // Validate Idempotency-Key header.
    if (!idempotencyKey || idempotencyKey.trim().length === 0) {
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        error: "Bad Request",
        message: "Idempotency-Key header is required.",
      });
    }

    const trimmedKey = idempotencyKey.trim();
    if (!UUID_V4_REGEX.test(trimmedKey)) {
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        error: "Bad Request",
        message: "Idempotency-Key header must be a valid UUIDv4.",
      });
    }

    const expectedVersion = parseIfMatchExpectedVersion(ifMatch);

    try {
      const result = await this.updateSupplierService.execute(
        {
          organizationId,
          supplierId,
          code: dto.code,
          name: dto.name,
          expectedVersion: Number(expectedVersion),
          idempotencyKey: trimmedKey,
        } as UpdateSupplierParams,
        principal,
      );

      response.setHeader("ETag", `"${result.supplier.version}"`);

      return toSupplierResponse(result.supplier);
    } catch (error: unknown) {
      if (error instanceof IdempotencyKeyConflictError) {
        throw new ConflictException({
          statusCode: HttpStatus.CONFLICT,
          error: "Conflict",
          message: "Idempotency key was already used for a different request.",
        });
      }

      if (error instanceof SupplierCodeConflictError) {
        throw new ConflictException({
          statusCode: HttpStatus.CONFLICT,
          error: "Conflict",
          message: "Supplier code already exists.",
        });
      }

      if (error instanceof ConcurrencyConflictError) {
        throw new PreconditionFailedException({
          statusCode: HttpStatus.PRECONDITION_FAILED,
          error: "Precondition Failed",
          message:
            "The supplier has been modified since you last retrieved it. Re-fetch the supplier and retry with the updated version.",
          details: {
            supplierId: error.supplierId,
            expectedVersion: error.expectedVersion,
          },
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

      // Handle P2025 (record not found) — the supplier doesn't exist at all.
      if (error instanceof Object && "code" in error && error.code === "P2025") {
        throw new NotFoundException({
          statusCode: HttpStatus.NOT_FOUND,
          error: "Not Found",
          message: "Supplier not found.",
        });
      }

      throw error;
    }
  }
}
