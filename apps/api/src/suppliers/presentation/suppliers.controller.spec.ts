import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpStatus,
  NotFoundException,
  PreconditionFailedException,
  HttpException,
} from "@nestjs/common";
import { Test, TestingModule } from "@nestjs/testing";
import { SuppliersController } from "./suppliers.controller.js";
import { CreateSupplierService } from "../application/create-supplier.service.js";
import { ListSuppliersService } from "../application/list-suppliers.service.js";
import { UpdateSupplierService } from "../application/update-supplier.service.js";
import { Supplier } from "../domain/supplier.entity.js";
import { SupplierCodeConflictError } from "../domain/supplier-code-conflict.error.js";
import { OrganizationAccessDeniedError } from "../domain/organization-access-denied.error.js";
import { OrganizationPermissionDeniedError } from "../../authorization/domain/organization-permission-denied.error.js";
import { OrganizationPermission } from "../../authorization/domain/organization-permission.js";
import { IdempotencyKeyConflictError } from "../../idempotency/domain/idempotency-key-conflict.error.js";
import { encodeSupplierCursor } from "../infrastructure/supplier-cursor.codec.js";
import { AuthenticatedPrincipal } from "../../auth/authenticated-principal.js";
import { ConcurrencyConflictError } from "../domain/concurrency-conflict.error.js";

interface HeaderWritableResponse {
  setHeader(name: string, value: string): void;
}

interface ResponseMock {
  readonly response: HeaderWritableResponse;
  readonly setHeader: jest.Mock<void, [string, string]>;
}

describe("SuppliersController", () => {
  let controller: SuppliersController;
  let mockCreateService: { execute: jest.Mock };
  let mockListService: { execute: jest.Mock };
  let mockUpdateService: { execute: jest.Mock };

  const mockPrincipal = new AuthenticatedPrincipal({
    authIssuer: "https://auth.example.com",
    authSubject: "user-123",
  });

  const orgId = "0191eb5a-3c22-7901-8fb5-03716d654321";
  const validIdempotencyKey = "550e8400-e29b-41d4-a716-446655440000";

  beforeEach(async () => {
    mockCreateService = { execute: jest.fn() };
    mockListService = { execute: jest.fn() };
    mockUpdateService = { execute: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [SuppliersController],
      providers: [
        { provide: CreateSupplierService, useValue: mockCreateService },
        { provide: ListSuppliersService, useValue: mockListService },
        { provide: UpdateSupplierService, useValue: mockUpdateService },
      ],
    }).compile();

    controller = module.get<SuppliersController>(SuppliersController);
  });

  describe("create", () => {
    it("successfully creates a supplier with valid Idempotency-Key", async () => {
      const now = new Date();
      const mockSupplier = new Supplier({
        id: "0191eb5a-3c22-7901-8fb5-03716d123456",
        organizationId: orgId,
        code: "acme-industrial",
        name: "ACME Industrial",
        version: 1,
        createdAt: now,
        updatedAt: now,
      });

      mockCreateService.execute.mockResolvedValue(mockSupplier);

      const response = await controller.create(
        orgId,
        { code: "acme-industrial", name: "ACME Industrial" },
        mockPrincipal,
        validIdempotencyKey,
      );

      expect(response).toEqual({
        id: "0191eb5a-3c22-7901-8fb5-03716d123456",
        organizationId: orgId,
        code: "acme-industrial",
        name: "ACME Industrial",
        version: 1,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      });

      expect(mockCreateService.execute).toHaveBeenCalledWith(
        {
          organizationId: orgId,
          code: "acme-industrial",
          name: "ACME Industrial",
          idempotencyKey: validIdempotencyKey,
        },
        mockPrincipal,
      );
    });

    it("throws BadRequestException when Idempotency-Key header is missing", async () => {
      await expect(
        controller.create(
          orgId,
          { code: "acme-industrial", name: "ACME Industrial" },
          mockPrincipal,
          undefined,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it("throws BadRequestException when Idempotency-Key header is empty", async () => {
      await expect(
        controller.create(
          orgId,
          { code: "acme-industrial", name: "ACME Industrial" },
          mockPrincipal,
          "",
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it("throws BadRequestException when Idempotency-Key is not a valid UUIDv4", async () => {
      await expect(
        controller.create(
          orgId,
          { code: "acme-industrial", name: "ACME Industrial" },
          mockPrincipal,
          "not-a-uuid",
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it("rejects UUIDv1 as invalid Idempotency-Key", async () => {
      await expect(
        controller.create(
          orgId,
          { code: "acme-industrial", name: "ACME Industrial" },
          mockPrincipal,
          "550e8400-e29b-11d4-a716-446655440000", // version 1
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it("translates IdempotencyKeyConflictError to HTTP 409", async () => {
      mockCreateService.execute.mockRejectedValue(
        new IdempotencyKeyConflictError(validIdempotencyKey),
      );

      await expect(
        controller.create(
          orgId,
          { code: "acme-industrial", name: "ACME Industrial" },
          mockPrincipal,
          validIdempotencyKey,
        ),
      ).rejects.toThrow(
        new ConflictException({
          statusCode: HttpStatus.CONFLICT,
          error: "Conflict",
          message: "Idempotency key was already used for a different request.",
        }),
      );
    });

    it("translates SupplierCodeConflictError to HTTP 409", async () => {
      mockCreateService.execute.mockRejectedValue(new SupplierCodeConflictError("acme-industrial"));

      await expect(
        controller.create(
          orgId,
          { code: "acme-industrial", name: "ACME Industrial" },
          mockPrincipal,
          validIdempotencyKey,
        ),
      ).rejects.toThrow(
        new ConflictException({
          statusCode: HttpStatus.CONFLICT,
          error: "Conflict",
          message: "Supplier code already exists.",
        }),
      );
    });

    it("translates OrganizationPermissionDeniedError to HTTP 403", async () => {
      mockCreateService.execute.mockRejectedValue(
        new OrganizationPermissionDeniedError(
          orgId,
          mockPrincipal.authSubject,
          "MEMBER",
          OrganizationPermission.SupplierCreate,
        ),
      );

      await expect(
        controller.create(
          orgId,
          { code: "acme-industrial", name: "ACME Industrial" },
          mockPrincipal,
          validIdempotencyKey,
        ),
      ).rejects.toThrow(
        new ForbiddenException({
          statusCode: HttpStatus.FORBIDDEN,
          error: "Forbidden",
          message: "Insufficient organization permission.",
        }),
      );
    });

    it("translates OrganizationAccessDeniedError to HTTP 404", async () => {
      mockCreateService.execute.mockRejectedValue(new OrganizationAccessDeniedError());

      await expect(
        controller.create(
          orgId,
          { code: "acme-industrial", name: "ACME Industrial" },
          mockPrincipal,
          validIdempotencyKey,
        ),
      ).rejects.toThrow(
        new NotFoundException({
          statusCode: HttpStatus.NOT_FOUND,
          error: "Not Found",
          message: "Organization not found.",
        }),
      );
    });

    it("rethrows unexpected errors", async () => {
      const error = new Error("Database network failure");
      mockCreateService.execute.mockRejectedValue(error);

      await expect(
        controller.create(
          orgId,
          { code: "acme-industrial", name: "ACME Industrial" },
          mockPrincipal,
          validIdempotencyKey,
        ),
      ).rejects.toThrow(error);
    });
  });

  describe("list", () => {
    it("successfully lists suppliers without cursor and returns nextCursor null", async () => {
      const now = new Date();
      const mockSupplier = new Supplier({
        id: "0191eb5a-3c22-7901-8fb5-03716d123456",
        organizationId: orgId,
        code: "acme-industrial",
        name: "ACME Industrial",
        version: 1,
        createdAt: now,
        updatedAt: now,
      });

      mockListService.execute.mockResolvedValue({
        items: [mockSupplier],
        hasMore: false,
        nextCursorCode: null,
      });

      const response = await controller.list(orgId, { limit: 20 }, mockPrincipal);

      expect(response).toEqual({
        items: [
          {
            id: "0191eb5a-3c22-7901-8fb5-03716d123456",
            organizationId: orgId,
            code: "acme-industrial",
            name: "ACME Industrial",
            version: 1,
            createdAt: now.toISOString(),
            updatedAt: now.toISOString(),
          },
        ],
        pageInfo: {
          nextCursor: null,
        },
      });
    });

    it("encodes nextCursor when nextCursorCode is returned", async () => {
      const now = new Date();
      const mockSupplier = new Supplier({
        id: "0191eb5a-3c22-7901-8fb5-03716d123456",
        organizationId: orgId,
        code: "acme-industrial",
        name: "ACME Industrial",
        version: 1,
        createdAt: now,
        updatedAt: now,
      });

      mockListService.execute.mockResolvedValue({
        items: [mockSupplier],
        hasMore: true,
        nextCursorCode: "acme-industrial",
      });

      const response = await controller.list(orgId, { limit: 1 }, mockPrincipal);

      expect(response.pageInfo.nextCursor).toBeDefined();
      expect(typeof response.pageInfo.nextCursor).toBe("string");
    });

    it("decodes valid cursor and passes to list service", async () => {
      const cursor = encodeSupplierCursor({
        version: 1,
        organizationId: orgId,
        code: "acme-industrial",
      });

      mockListService.execute.mockResolvedValue({
        items: [],
        hasMore: false,
        nextCursorCode: null,
      });

      await controller.list(orgId, { limit: 10, cursor }, mockPrincipal);

      expect(mockListService.execute).toHaveBeenCalledWith(
        {
          organizationId: orgId,
          limit: 10,
          cursor: { code: "acme-industrial" },
        },
        mockPrincipal,
      );
    });

    it("throws BadRequestException on malformed cursor", async () => {
      await expect(
        controller.list(orgId, { limit: 10, cursor: "malformed-cursor!" }, mockPrincipal),
      ).rejects.toThrow(
        new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          error: "Bad Request",
          message: "Invalid supplier cursor.",
        }),
      );
    });

    it("translates OrganizationPermissionDeniedError to HTTP 403 during listing", async () => {
      mockListService.execute.mockRejectedValue(
        new OrganizationPermissionDeniedError(
          orgId,
          mockPrincipal.authSubject,
          "MEMBER",
          OrganizationPermission.SupplierRead,
        ),
      );

      await expect(controller.list(orgId, { limit: 20 }, mockPrincipal)).rejects.toThrow(
        new ForbiddenException({
          statusCode: HttpStatus.FORBIDDEN,
          error: "Forbidden",
          message: "Insufficient organization permission.",
        }),
      );
    });

    it("translates OrganizationAccessDeniedError to HTTP 404 during listing", async () => {
      mockListService.execute.mockRejectedValue(new OrganizationAccessDeniedError());

      await expect(controller.list(orgId, { limit: 20 }, mockPrincipal)).rejects.toThrow(
        new NotFoundException({
          statusCode: HttpStatus.NOT_FOUND,
          error: "Not Found",
          message: "Organization not found.",
        }),
      );
    });

    it("rethrows unexpected errors during listing", async () => {
      const error = new Error("Database read failure");
      mockListService.execute.mockRejectedValue(error);

      await expect(controller.list(orgId, { limit: 20 }, mockPrincipal)).rejects.toThrow(error);
    });
  });

  describe("update", () => {
    const supplierId = "0191eb5a-3c22-7901-8fb5-03716d999999";
    const makeResponse = (): ResponseMock => {
      const setHeader = jest.fn<void, [string, string]>();
      return {
        response: { setHeader },
        setHeader,
      };
    };

    it("accepts quoted strong If-Match, sets ETag, and forwards expectedVersion", async () => {
      const now = new Date();
      const response = makeResponse();
      const updatedSupplier = new Supplier({
        id: supplierId,
        organizationId: orgId,
        code: "acme-industrial",
        name: "ACME Updated",
        version: 2,
        createdAt: now,
        updatedAt: now,
      });

      mockUpdateService.execute.mockResolvedValue({
        supplier: updatedSupplier,
        created: false,
      });

      const result = await controller.update(
        orgId,
        supplierId,
        { name: "ACME Updated" },
        mockPrincipal,
        response.response,
        '"1"',
        validIdempotencyKey,
      );

      expect(mockUpdateService.execute).toHaveBeenCalledWith(
        {
          organizationId: orgId,
          supplierId,
          code: undefined,
          name: "ACME Updated",
          expectedVersion: 1,
          idempotencyKey: validIdempotencyKey,
        },
        mockPrincipal,
      );

      expect(response.setHeader).toHaveBeenCalledWith("ETag", '"2"');
      expect(result).toEqual({
        id: supplierId,
        organizationId: orgId,
        code: "acme-industrial",
        name: "ACME Updated",
        version: 2,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      });
    });

    it("returns 428 when If-Match is missing", async () => {
      const response = makeResponse();

      const rejected = await controller
        .update(
          orgId,
          supplierId,
          { name: "ACME Updated" },
          mockPrincipal,
          response.response,
          undefined,
          validIdempotencyKey,
        )
        .catch((error: unknown) => error);

      if (!(rejected instanceof HttpException)) {
        throw rejected;
      }

      expect(rejected.getStatus()).toBe(HttpStatus.PRECONDITION_REQUIRED);

      expect(mockUpdateService.execute).not.toHaveBeenCalled();
    });

    it("returns 400 when Idempotency-Key is missing for PATCH", async () => {
      const response = makeResponse();

      await expect(
        controller.update(
          orgId,
          supplierId,
          { name: "ACME Updated" },
          mockPrincipal,
          response.response,
          '"1"',
          undefined,
        ),
      ).rejects.toThrow(BadRequestException);

      expect(mockUpdateService.execute).not.toHaveBeenCalled();
    });

    it("returns 400 when Idempotency-Key is invalid for PATCH", async () => {
      const response = makeResponse();

      await expect(
        controller.update(
          orgId,
          supplierId,
          { name: "ACME Updated" },
          mockPrincipal,
          response.response,
          '"1"',
          "not-a-uuid-v4",
        ),
      ).rejects.toThrow(BadRequestException);

      expect(mockUpdateService.execute).not.toHaveBeenCalled();
    });

    it.each(["1", 'W/"1"', "*", '"abc"', '"0"', '"-1"', '"1.5"', '"1","2"', '"9007199254740992"'])(
      "returns 400 for malformed If-Match: %s",
      async (ifMatch) => {
        const response = makeResponse();

        await expect(
          controller.update(
            orgId,
            supplierId,
            { name: "ACME Updated" },
            mockPrincipal,
            response.response,
            ifMatch,
            validIdempotencyKey,
          ),
        ).rejects.toThrow(BadRequestException);

        expect(mockUpdateService.execute).not.toHaveBeenCalled();
      },
    );

    it("translates stale precondition to 412 without fabricated actualVersion", async () => {
      const response = makeResponse();
      mockUpdateService.execute.mockRejectedValue(new ConcurrencyConflictError(supplierId, 1));

      const rejected = await controller
        .update(
          orgId,
          supplierId,
          { name: "ACME Updated" },
          mockPrincipal,
          response.response,
          '"1"',
          validIdempotencyKey,
        )
        .catch((error: unknown) => error);

      if (!(rejected instanceof PreconditionFailedException)) {
        throw rejected;
      }

      const responseBody = rejected.getResponse();
      if (typeof responseBody !== "object" || responseBody === null) {
        throw new Error("Expected object error response body.");
      }
      const bodyRecord = responseBody as Record<string, unknown>;
      const details = bodyRecord["details"];
      if (typeof details !== "object" || details === null) {
        throw new Error("Expected details object in precondition failure response.");
      }
      const detailsRecord = details as Record<string, unknown>;

      expect(bodyRecord["statusCode"]).toBe(412);
      expect(detailsRecord["supplierId"]).toBe(supplierId);
      expect(detailsRecord["expectedVersion"]).toBe(1);
      expect(detailsRecord["actualVersion"]).toBeUndefined();
    });

    it("rethrows unexpected update errors", async () => {
      const response = makeResponse();
      const unexpected = new Error("unexpected update failure");
      mockUpdateService.execute.mockRejectedValue(unexpected);

      await expect(
        controller.update(
          orgId,
          supplierId,
          { name: "ACME Updated" },
          mockPrincipal,
          response.response,
          '"1"',
          validIdempotencyKey,
        ),
      ).rejects.toThrow(unexpected);
    });
  });
});
