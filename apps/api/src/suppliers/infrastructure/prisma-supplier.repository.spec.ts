// ==============================================================================
// PrismaSupplierRepository Unit Tests
// ==============================================================================

import { Test, TestingModule } from "@nestjs/testing";
import { Prisma, OrganizationMembershipRequiredError } from "@procureflow/database";
import { PrismaSupplierRepository } from "./prisma-supplier.repository.js";
import { OrganizationAuthorizationService } from "../../authorization/application/organization-authorization.service.js";
import { OrganizationPermission } from "../../authorization/domain/organization-permission.js";
import { IdempotencyService } from "../../idempotency/application/idempotency.service.js";
import { AuditService } from "../../audit/application/audit.service.js";
import { AuthenticatedPrincipal } from "../../auth/authenticated-principal.js";
import { SupplierCodeConflictError } from "../domain/supplier-code-conflict.error.js";
import { OrganizationAccessDeniedError } from "../domain/organization-access-denied.error.js";

describe("PrismaSupplierRepository", () => {
  let repository: PrismaSupplierRepository;
  let mockAuthorizationService: { run: jest.Mock };
  let mockIdempotencyService: { execute: jest.Mock };
  let mockAuditService: { record: jest.Mock };

  const mockPrincipal = new AuthenticatedPrincipal({
    authIssuer: "https://auth.example.com",
    authSubject: "user-123",
  });

  const orgId = "0191eb5a-3c22-7901-8fb5-03716d654321";
  const userId = "0191eb5a-3c22-7901-8fb5-03716d999999";

  beforeEach(async () => {
    mockAuthorizationService = { run: jest.fn() };
    mockIdempotencyService = { execute: jest.fn() };
    mockAuditService = { record: jest.fn().mockResolvedValue(undefined) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PrismaSupplierRepository,
        { provide: OrganizationAuthorizationService, useValue: mockAuthorizationService },
        { provide: IdempotencyService, useValue: mockIdempotencyService },
        { provide: AuditService, useValue: mockAuditService },
      ],
    }).compile();

    repository = module.get<PrismaSupplierRepository>(PrismaSupplierRepository);
  });

  describe("create", () => {
    const createParams = {
      organizationId: orgId,
      code: "acme-industrial",
      name: "ACME Industrial",
      idempotencyKey: "550e8400-e29b-41d4-a716-446655440000",
    };

    it("executes idempotency-guarded supplier creation with audit logging", async () => {
      const now = new Date();
      const mockRecord = {
        id: "0191eb5a-3c22-7901-8fb5-03716d123456",
        organizationId: orgId,
        code: "acme-industrial",
        name: "ACME Industrial",
        createdAt: now,
        updatedAt: now,
      };

      const mockTx = {
        supplier: { create: jest.fn().mockResolvedValue(mockRecord) },
      };

      mockAuthorizationService.run.mockImplementation(
        (
          _principal: unknown,
          _orgId: unknown,
          _perm: unknown,
          operation: (ctx: { transaction: unknown; user: { id: string } }) => Promise<unknown>,
        ) => operation({ transaction: mockTx, user: { id: userId } }),
      );

      // Simulate idempotency service executing the callback (new claim)
      mockIdempotencyService.execute.mockImplementation(
        async (_tx: unknown, _params: unknown, action: (id: string) => Promise<unknown>) => {
          const result = (await action("idem-record-1")) as {
            statusCode: number;
            body: Record<string, unknown>;
          };
          return {
            replay: false,
            statusCode: result.statusCode,
            body: result.body,
            idempotencyRecordId: "idem-record-1",
          };
        },
      );

      const result = await repository.create(createParams, mockPrincipal);

      expect(mockAuthorizationService.run).toHaveBeenCalledWith(
        mockPrincipal,
        orgId,
        OrganizationPermission.SupplierCreate,
        expect.any(Function),
      );
      expect(mockIdempotencyService.execute).toHaveBeenCalledTimes(1);
      expect(mockAuditService.record).toHaveBeenCalledWith(
        mockTx,
        expect.objectContaining({
          organizationId: orgId,
          actorUserId: userId,
          action: "supplier.created",
          resourceType: "supplier",
          resourceId: mockRecord.id,
          metadata: { code: "acme-industrial", name: "ACME Industrial" },
          idempotencyRecordId: "idem-record-1",
        }),
      );
      expect(result.id).toBe(mockRecord.id);
      expect(result.code).toBe("acme-industrial");
    });

    it("returns Supplier from cached body on replay", async () => {
      const cachedBody = {
        id: "0191eb5a-3c22-7901-8fb5-03716d123456",
        organizationId: orgId,
        code: "acme-industrial",
        name: "ACME Industrial",
        createdAt: "2026-09-21T00:00:00.000Z",
        updatedAt: "2026-09-21T00:00:00.000Z",
      };

      mockAuthorizationService.run.mockImplementation(
        (
          _principal: unknown,
          _orgId: unknown,
          _perm: unknown,
          operation: (ctx: { transaction: unknown; user: { id: string } }) => Promise<unknown>,
        ) => operation({ transaction: {}, user: { id: userId } }),
      );

      mockIdempotencyService.execute.mockResolvedValue({
        replay: true,
        statusCode: 201,
        body: cachedBody,
        idempotencyRecordId: "idem-record-1",
      });

      const result = await repository.create(createParams, mockPrincipal);

      expect(result.id).toBe(cachedBody.id);
      expect(result.code).toBe("acme-industrial");
      expect(result.createdAt).toEqual(new Date("2026-09-21T00:00:00.000Z"));
      expect(mockAuditService.record).not.toHaveBeenCalled();
    });

    it("translates P2002 on suppliers_organization_code_key to SupplierCodeConflictError", async () => {
      const p2002Error = new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "7.10.0",
        meta: {
          driverAdapterError: {
            cause: {
              constraint: {
                index: "suppliers_organization_code_key",
              },
            },
          },
        },
      });

      const mockTx = {
        supplier: { create: jest.fn().mockRejectedValue(p2002Error) },
      };

      mockAuthorizationService.run.mockImplementation(
        (
          _principal: unknown,
          _orgId: unknown,
          _perm: unknown,
          operation: (ctx: { transaction: unknown; user: { id: string } }) => Promise<unknown>,
        ) => operation({ transaction: mockTx, user: { id: userId } }),
      );

      mockIdempotencyService.execute.mockImplementation(
        async (_tx: unknown, _params: unknown, action: (id: string) => Promise<unknown>) =>
          action("idem-record-1"),
      );

      await expect(repository.create(createParams, mockPrincipal)).rejects.toThrow(
        SupplierCodeConflictError,
      );
    });

    it("translates P2002 on target containing 'code' to SupplierCodeConflictError", async () => {
      const p2002Error = new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "7.10.0",
        meta: { target: ["organization_id", "code"] },
      });

      const mockTx = {
        supplier: { create: jest.fn().mockRejectedValue(p2002Error) },
      };

      mockAuthorizationService.run.mockImplementation(
        (
          _principal: unknown,
          _orgId: unknown,
          _perm: unknown,
          operation: (ctx: { transaction: unknown; user: { id: string } }) => Promise<unknown>,
        ) => operation({ transaction: mockTx, user: { id: userId } }),
      );

      mockIdempotencyService.execute.mockImplementation(
        async (_tx: unknown, _params: unknown, action: (id: string) => Promise<unknown>) =>
          action("idem-record-1"),
      );

      await expect(repository.create(createParams, mockPrincipal)).rejects.toThrow(
        SupplierCodeConflictError,
      );
    });

    it("translates P2002 on suppliers_organization_id_code_key to SupplierCodeConflictError", async () => {
      const p2002Error = new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "7.10.0",
        meta: {
          driverAdapterError: {
            cause: {
              constraint: {
                index: "suppliers_organization_id_code_key",
              },
            },
          },
        },
      });

      const mockTx = {
        supplier: { create: jest.fn().mockRejectedValue(p2002Error) },
      };

      mockAuthorizationService.run.mockImplementation(
        (
          _principal: unknown,
          _orgId: unknown,
          _perm: unknown,
          operation: (ctx: { transaction: unknown; user: { id: string } }) => Promise<unknown>,
        ) => operation({ transaction: mockTx, user: { id: userId } }),
      );

      mockIdempotencyService.execute.mockImplementation(
        async (_tx: unknown, _params: unknown, action: (id: string) => Promise<unknown>) =>
          action("idem-record-1"),
      );

      await expect(repository.create(createParams, mockPrincipal)).rejects.toThrow(
        SupplierCodeConflictError,
      );
    });

    it("rethrows unrelated P2002 errors", async () => {
      const unrelatedP2002 = new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "7.10.0",
        meta: { target: ["unrelated_column"] },
      });

      const mockTx = {
        supplier: { create: jest.fn().mockRejectedValue(unrelatedP2002) },
      };

      mockAuthorizationService.run.mockImplementation(
        (
          _principal: unknown,
          _orgId: unknown,
          _perm: unknown,
          operation: (ctx: { transaction: unknown; user: { id: string } }) => Promise<unknown>,
        ) => operation({ transaction: mockTx, user: { id: userId } }),
      );

      mockIdempotencyService.execute.mockImplementation(
        async (_tx: unknown, _params: unknown, action: (id: string) => Promise<unknown>) =>
          action("idem-record-1"),
      );

      await expect(repository.create(createParams, mockPrincipal)).rejects.toThrow(unrelatedP2002);
    });

    it("maps OrganizationMembershipRequiredError to OrganizationAccessDeniedError", async () => {
      mockAuthorizationService.run.mockRejectedValue(
        new OrganizationMembershipRequiredError(orgId, "user-123"),
      );

      await expect(repository.create(createParams, mockPrincipal)).rejects.toThrow(
        OrganizationAccessDeniedError,
      );
    });

    it("rethrows unexpected authorization errors unchanged", async () => {
      const unexpectedError = new Error("Database connection timeout");
      mockAuthorizationService.run.mockRejectedValue(unexpectedError);

      await expect(repository.create(createParams, mockPrincipal)).rejects.toThrow(unexpectedError);
    });
  });

  describe("list", () => {
    it("executes through authorization with explicit organizationId predicate and code ASC", async () => {
      const now = new Date();
      const mockRecords = [
        {
          id: "id-1",
          organizationId: orgId,
          code: "alpha",
          name: "Alpha",
          createdAt: now,
          updatedAt: now,
        },
        {
          id: "id-2",
          organizationId: orgId,
          code: "beta",
          name: "Beta",
          createdAt: now,
          updatedAt: now,
        },
      ];

      const mockTx = { supplier: { findMany: jest.fn().mockResolvedValue(mockRecords) } };

      mockAuthorizationService.run.mockImplementation(
        (
          _principal: unknown,
          _orgId: unknown,
          _perm: unknown,
          operation: (ctx: { transaction: unknown }) => Promise<unknown>,
        ) => operation({ transaction: mockTx }),
      );

      const result = await repository.list({ organizationId: orgId, limit: 20 }, mockPrincipal);

      expect(mockAuthorizationService.run).toHaveBeenCalledWith(
        mockPrincipal,
        orgId,
        OrganizationPermission.SupplierRead,
        expect.any(Function),
      );
      expect(result.items.length).toBe(2);
      expect(result.hasMore).toBe(false);
      expect(result.nextCursorCode).toBeNull();
    });

    it("applies cursor predicate code > cursor.code", async () => {
      const mockTx = { supplier: { findMany: jest.fn().mockResolvedValue([]) } };

      mockAuthorizationService.run.mockImplementation(
        (
          _principal: unknown,
          _orgId: unknown,
          _perm: unknown,
          operation: (ctx: { transaction: unknown }) => Promise<unknown>,
        ) => operation({ transaction: mockTx }),
      );

      await repository.list(
        { organizationId: orgId, limit: 10, cursor: { code: "acme" } },
        mockPrincipal,
      );

      expect(mockTx.supplier.findMany).toHaveBeenCalledWith({
        where: { organizationId: orgId, code: { gt: "acme" } },
        orderBy: { code: "asc" },
        take: 11,
      });
    });

    it("detects extra row, slices to limit, and sets nextCursorCode", async () => {
      const now = new Date();
      const mockRecords = [
        {
          id: "id-1",
          organizationId: orgId,
          code: "alpha",
          name: "Alpha",
          createdAt: now,
          updatedAt: now,
        },
        {
          id: "id-2",
          organizationId: orgId,
          code: "beta",
          name: "Beta",
          createdAt: now,
          updatedAt: now,
        },
        {
          id: "id-3",
          organizationId: orgId,
          code: "gamma",
          name: "Gamma",
          createdAt: now,
          updatedAt: now,
        },
      ];

      const mockTx = { supplier: { findMany: jest.fn().mockResolvedValue(mockRecords) } };

      mockAuthorizationService.run.mockImplementation(
        (
          _principal: unknown,
          _orgId: unknown,
          _perm: unknown,
          operation: (ctx: { transaction: unknown }) => Promise<unknown>,
        ) => operation({ transaction: mockTx }),
      );

      const result = await repository.list({ organizationId: orgId, limit: 2 }, mockPrincipal);

      expect(result.items.length).toBe(2);
      expect(result.hasMore).toBe(true);
      expect(result.nextCursorCode).toBe("beta");
    });

    it("maps OrganizationMembershipRequiredError during list", async () => {
      mockAuthorizationService.run.mockRejectedValue(
        new OrganizationMembershipRequiredError(orgId, "user-123"),
      );

      await expect(
        repository.list({ organizationId: orgId, limit: 20 }, mockPrincipal),
      ).rejects.toThrow(OrganizationAccessDeniedError);
    });

    it("rethrows unexpected errors during list unchanged", async () => {
      const unexpectedError = new Error("Database connection timeout");
      mockAuthorizationService.run.mockRejectedValue(unexpectedError);

      await expect(
        repository.list({ organizationId: orgId, limit: 20 }, mockPrincipal),
      ).rejects.toThrow(unexpectedError);
    });
  });

  describe("update", () => {
    const updateParams = {
      organizationId: orgId,
      supplierId: "0191eb5a-3c22-7901-8fb5-03716d111111",
      expectedVersion: 1,
      idempotencyKey: "550e8400-e29b-41d4-a716-446655440000",
      name: "Updated Name",
    };

    it("translates update P2002 when target is string 'code'", async () => {
      const p2002Error = new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "7.10.0",
        meta: {
          target: "code",
        },
      });

      const mockTx = {
        supplier: {
          update: jest.fn().mockRejectedValue(p2002Error),
          findUnique: jest.fn(),
        },
      };

      mockAuthorizationService.run.mockImplementation(
        (
          _principal: unknown,
          _orgId: unknown,
          _perm: unknown,
          operation: (ctx: { transaction: unknown; user: { id: string } }) => Promise<unknown>,
        ) => operation({ transaction: mockTx, user: { id: userId } }),
      );

      mockIdempotencyService.execute.mockImplementation(
        async (_tx: unknown, _params: unknown, action: (id: string) => Promise<unknown>) => {
          const result = (await action("idem-record-1")) as {
            statusCode: number;
            body: Record<string, unknown>;
          };
          return {
            replay: false,
            statusCode: result.statusCode,
            body: result.body,
            idempotencyRecordId: "idem-record-1",
          };
        },
      );

      await expect(repository.update(updateParams, mockPrincipal)).rejects.toThrow(
        SupplierCodeConflictError,
      );
    });

    it("translates update P2002 from driverAdapterError constraint index", async () => {
      const p2002Error = new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "7.10.0",
        meta: {
          driverAdapterError: {
            cause: {
              constraint: {
                index: "suppliers_organization_id_code_key",
              },
            },
          },
        },
      });

      const mockTx = {
        supplier: {
          update: jest.fn().mockRejectedValue(p2002Error),
          findUnique: jest.fn(),
        },
      };

      mockAuthorizationService.run.mockImplementation(
        (
          _principal: unknown,
          _orgId: unknown,
          _perm: unknown,
          operation: (ctx: { transaction: unknown; user: { id: string } }) => Promise<unknown>,
        ) => operation({ transaction: mockTx, user: { id: userId } }),
      );

      mockIdempotencyService.execute.mockImplementation(
        async (_tx: unknown, _params: unknown, action: (id: string) => Promise<unknown>) => {
          const result = (await action("idem-record-1")) as {
            statusCode: number;
            body: Record<string, unknown>;
          };
          return {
            replay: false,
            statusCode: result.statusCode,
            body: result.body,
            idempotencyRecordId: "idem-record-1",
          };
        },
      );

      await expect(repository.update(updateParams, mockPrincipal)).rejects.toThrow(
        SupplierCodeConflictError,
      );
    });

    it("translates update P2002 when target is [organizationId, code]", async () => {
      const p2002Error = new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "7.10.0",
        meta: {
          target: ["organizationId", "code"],
        },
      });

      const mockTx = {
        supplier: {
          update: jest.fn().mockRejectedValue(p2002Error),
          findUnique: jest.fn(),
        },
      };

      mockAuthorizationService.run.mockImplementation(
        (
          _principal: unknown,
          _orgId: unknown,
          _perm: unknown,
          operation: (ctx: { transaction: unknown; user: { id: string } }) => Promise<unknown>,
        ) => operation({ transaction: mockTx, user: { id: userId } }),
      );

      mockIdempotencyService.execute.mockImplementation(
        async (_tx: unknown, _params: unknown, action: (id: string) => Promise<unknown>) => {
          const result = (await action("idem-record-1")) as {
            statusCode: number;
            body: Record<string, unknown>;
          };
          return {
            replay: false,
            statusCode: result.statusCode,
            body: result.body,
            idempotencyRecordId: "idem-record-1",
          };
        },
      );

      await expect(repository.update(updateParams, mockPrincipal)).rejects.toThrow(
        SupplierCodeConflictError,
      );
    });

    it("rethrows unrelated update P2002 when target array does not include code", async () => {
      const unrelatedP2002 = new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "7.10.0",
        meta: {
          target: ["unrelated_column"],
        },
      });

      const mockTx = {
        supplier: {
          update: jest.fn().mockRejectedValue(unrelatedP2002),
          findUnique: jest.fn(),
        },
      };

      mockAuthorizationService.run.mockImplementation(
        (
          _principal: unknown,
          _orgId: unknown,
          _perm: unknown,
          operation: (ctx: { transaction: unknown; user: { id: string } }) => Promise<unknown>,
        ) => operation({ transaction: mockTx, user: { id: userId } }),
      );

      mockIdempotencyService.execute.mockImplementation(
        async (_tx: unknown, _params: unknown, action: (id: string) => Promise<unknown>) => {
          const result = (await action("idem-record-1")) as {
            statusCode: number;
            body: Record<string, unknown>;
          };
          return {
            replay: false,
            statusCode: result.statusCode,
            body: result.body,
            idempotencyRecordId: "idem-record-1",
          };
        },
      );

      await expect(repository.update(updateParams, mockPrincipal)).rejects.toThrow(unrelatedP2002);
    });

    it("rethrows unrelated update P2002 when meta is missing", async () => {
      const unrelatedP2002 = new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "7.10.0",
      });

      const mockTx = {
        supplier: {
          update: jest.fn().mockRejectedValue(unrelatedP2002),
          findUnique: jest.fn(),
        },
      };

      mockAuthorizationService.run.mockImplementation(
        (
          _principal: unknown,
          _orgId: unknown,
          _perm: unknown,
          operation: (ctx: { transaction: unknown; user: { id: string } }) => Promise<unknown>,
        ) => operation({ transaction: mockTx, user: { id: userId } }),
      );

      mockIdempotencyService.execute.mockImplementation(
        async (_tx: unknown, _params: unknown, action: (id: string) => Promise<unknown>) => {
          const result = (await action("idem-record-1")) as {
            statusCode: number;
            body: Record<string, unknown>;
          };
          return {
            replay: false,
            statusCode: result.statusCode,
            body: result.body,
            idempotencyRecordId: "idem-record-1",
          };
        },
      );

      await expect(repository.update(updateParams, mockPrincipal)).rejects.toThrow(unrelatedP2002);
    });
  });
});
