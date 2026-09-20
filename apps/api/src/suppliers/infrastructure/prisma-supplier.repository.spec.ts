import { Test, TestingModule } from "@nestjs/testing";
import { Prisma, OrganizationMembershipRequiredError } from "@procureflow/database";
import { PrismaSupplierRepository } from "./prisma-supplier.repository.js";
import { OrganizationAuthorizationService } from "../../authorization/application/organization-authorization.service.js";
import { OrganizationPermission } from "../../authorization/domain/organization-permission.js";
import { AuthenticatedPrincipal } from "../../auth/authenticated-principal.js";
import { SupplierCodeConflictError } from "../domain/supplier-code-conflict.error.js";
import { OrganizationAccessDeniedError } from "../domain/organization-access-denied.error.js";

describe("PrismaSupplierRepository", () => {
  let repository: PrismaSupplierRepository;
  let mockAuthorizationService: { run: jest.Mock };

  const mockPrincipal = new AuthenticatedPrincipal({
    authIssuer: "https://auth.example.com",
    authSubject: "user-123",
  });

  const orgId = "0191eb5a-3c22-7901-8fb5-03716d654321";

  beforeEach(async () => {
    mockAuthorizationService = {
      run: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PrismaSupplierRepository,
        {
          provide: OrganizationAuthorizationService,
          useValue: mockAuthorizationService,
        },
      ],
    }).compile();

    repository = module.get<PrismaSupplierRepository>(PrismaSupplierRepository);
  });

  describe("create", () => {
    it("executes through TenantAccessService and writes explicit organizationId", async () => {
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
        supplier: {
          create: jest.fn().mockResolvedValue(mockRecord),
        },
      };

      mockAuthorizationService.run.mockImplementation(
        (
          _principal: unknown,
          _orgId: unknown,
          _perm: unknown,
          operation: (ctx: { transaction: unknown }) => Promise<unknown>,
        ) => operation({ transaction: mockTx }),
      );

      const result = await repository.create(
        {
          organizationId: orgId,
          code: "acme-industrial",
          name: "ACME Industrial",
        },
        mockPrincipal,
      );

      expect(mockAuthorizationService.run).toHaveBeenCalledWith(
        mockPrincipal,
        orgId,
        OrganizationPermission.SupplierCreate,
        expect.any(Function),
      );
      expect(mockTx.supplier.create).toHaveBeenCalledWith({
        data: {
          organizationId: orgId,
          code: "acme-industrial",
          name: "ACME Industrial",
        },
      });
      expect(result.id).toBe(mockRecord.id);
      expect(result.code).toBe("acme-industrial");
      expect(result.organizationId).toBe(orgId);
    });

    it("translates P2002 constraint violation on suppliers_organization_code_key to SupplierCodeConflictError", async () => {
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
        supplier: {
          create: jest.fn().mockRejectedValue(p2002Error),
        },
      };

      mockAuthorizationService.run.mockImplementation(
        (
          _principal: unknown,
          _orgId: unknown,
          _perm: unknown,
          operation: (ctx: { transaction: unknown }) => Promise<unknown>,
        ) => operation({ transaction: mockTx }),
      );

      await expect(
        repository.create(
          {
            organizationId: orgId,
            code: "duplicate-code",
            name: "Duplicate",
          },
          mockPrincipal,
        ),
      ).rejects.toThrow(SupplierCodeConflictError);
    });

    it("translates P2002 constraint violation on target containing 'code' to SupplierCodeConflictError", async () => {
      const p2002Error = new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "7.10.0",
        meta: {
          target: ["organization_id", "code"],
        },
      });

      const mockTx = {
        supplier: {
          create: jest.fn().mockRejectedValue(p2002Error),
        },
      };

      mockAuthorizationService.run.mockImplementation(
        (
          _principal: unknown,
          _orgId: unknown,
          _perm: unknown,
          operation: (ctx: { transaction: unknown }) => Promise<unknown>,
        ) => operation({ transaction: mockTx }),
      );

      await expect(
        repository.create(
          {
            organizationId: orgId,
            code: "duplicate-code",
            name: "Duplicate",
          },
          mockPrincipal,
        ),
      ).rejects.toThrow(SupplierCodeConflictError);
    });

    it("rethrows unrelated P2002 errors (e.g. on another table or constraint)", async () => {
      const unrelatedP2002 = new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "7.10.0",
        meta: {
          target: ["unrelated_column"],
        },
      });

      const mockTx = {
        supplier: {
          create: jest.fn().mockRejectedValue(unrelatedP2002),
        },
      };

      mockAuthorizationService.run.mockImplementation(
        (
          _principal: unknown,
          _orgId: unknown,
          _perm: unknown,
          operation: (ctx: { transaction: unknown }) => Promise<unknown>,
        ) => operation({ transaction: mockTx }),
      );

      await expect(
        repository.create(
          {
            organizationId: orgId,
            code: "code",
            name: "Name",
          },
          mockPrincipal,
        ),
      ).rejects.toThrow(unrelatedP2002);
    });

    it("rethrows unknown errors during create", async () => {
      const genericError = new Error("Database connection lost");
      const mockTx = {
        supplier: {
          create: jest.fn().mockRejectedValue(genericError),
        },
      };

      mockAuthorizationService.run.mockImplementation(
        (
          _principal: unknown,
          _orgId: unknown,
          _perm: unknown,
          operation: (ctx: { transaction: unknown }) => Promise<unknown>,
        ) => operation({ transaction: mockTx }),
      );

      await expect(
        repository.create(
          {
            organizationId: orgId,
            code: "code",
            name: "Name",
          },
          mockPrincipal,
        ),
      ).rejects.toThrow(genericError);
    });

    it("maps OrganizationMembershipRequiredError to OrganizationAccessDeniedError", async () => {
      mockAuthorizationService.run.mockRejectedValue(
        new OrganizationMembershipRequiredError(orgId, "user-123"),
      );

      await expect(
        repository.create(
          {
            organizationId: orgId,
            code: "code",
            name: "Name",
          },
          mockPrincipal,
        ),
      ).rejects.toThrow(OrganizationAccessDeniedError);
    });
  });

  describe("list", () => {
    it("executes through TenantAccessService with explicit organizationId predicate and code ASC", async () => {
      const now = new Date();
      const mockRecords = [
        {
          id: "0191eb5a-3c22-7901-8fb5-03716d111111",
          organizationId: orgId,
          code: "alpha",
          name: "Alpha",
          createdAt: now,
          updatedAt: now,
        },
        {
          id: "0191eb5a-3c22-7901-8fb5-03716d222222",
          organizationId: orgId,
          code: "beta",
          name: "Beta",
          createdAt: now,
          updatedAt: now,
        },
      ];

      const mockTx = {
        supplier: {
          findMany: jest.fn().mockResolvedValue(mockRecords),
        },
      };

      mockAuthorizationService.run.mockImplementation(
        (
          _principal: unknown,
          _orgId: unknown,
          _perm: unknown,
          operation: (ctx: { transaction: unknown }) => Promise<unknown>,
        ) => operation({ transaction: mockTx }),
      );

      const result = await repository.list(
        {
          organizationId: orgId,
          limit: 20,
        },
        mockPrincipal,
      );

      expect(mockAuthorizationService.run).toHaveBeenCalledWith(
        mockPrincipal,
        orgId,
        OrganizationPermission.SupplierRead,
        expect.any(Function),
      );
      expect(mockTx.supplier.findMany).toHaveBeenCalledWith({
        where: {
          organizationId: orgId,
        },
        orderBy: {
          code: "asc",
        },
        take: 21,
      });

      expect(result.items.length).toBe(2);
      expect(result.hasMore).toBe(false);
      expect(result.nextCursorCode).toBeNull();
    });

    it("applies cursor predicate code > cursor.code when cursor is provided", async () => {
      const mockTx = {
        supplier: {
          findMany: jest.fn().mockResolvedValue([]),
        },
      };

      mockAuthorizationService.run.mockImplementation(
        (
          _principal: unknown,
          _orgId: unknown,
          _perm: unknown,
          operation: (ctx: { transaction: unknown }) => Promise<unknown>,
        ) => operation({ transaction: mockTx }),
      );

      const result = await repository.list(
        {
          organizationId: orgId,
          limit: 10,
          cursor: { code: "acme" },
        },
        mockPrincipal,
      );

      expect(mockTx.supplier.findMany).toHaveBeenCalledWith({
        where: {
          organizationId: orgId,
          code: {
            gt: "acme",
          },
        },
        orderBy: {
          code: "asc",
        },
        take: 11,
      });

      expect(result.items).toEqual([]);
      expect(result.hasMore).toBe(false);
      expect(result.nextCursorCode).toBeNull();
    });

    it("detects extra row, slices to limit, and sets nextCursorCode to last returned code", async () => {
      const now = new Date();
      // Request limit 2, return 3 rows (limit + 1)
      const mockRecords = [
        {
          id: "0191eb5a-3c22-7901-8fb5-03716d111111",
          organizationId: orgId,
          code: "alpha",
          name: "Alpha",
          createdAt: now,
          updatedAt: now,
        },
        {
          id: "0191eb5a-3c22-7901-8fb5-03716d222222",
          organizationId: orgId,
          code: "beta",
          name: "Beta",
          createdAt: now,
          updatedAt: now,
        },
        {
          id: "0191eb5a-3c22-7901-8fb5-03716d333333",
          organizationId: orgId,
          code: "gamma",
          name: "Gamma",
          createdAt: now,
          updatedAt: now,
        },
      ];

      const mockTx = {
        supplier: {
          findMany: jest.fn().mockResolvedValue(mockRecords),
        },
      };

      mockAuthorizationService.run.mockImplementation(
        (
          _principal: unknown,
          _orgId: unknown,
          _perm: unknown,
          operation: (ctx: { transaction: unknown }) => Promise<unknown>,
        ) => operation({ transaction: mockTx }),
      );

      const result = await repository.list(
        {
          organizationId: orgId,
          limit: 2,
        },
        mockPrincipal,
      );

      expect(result.items.length).toBe(2);
      expect(result.items[0]?.code).toBe("alpha");
      expect(result.items[1]?.code).toBe("beta");
      expect(result.hasMore).toBe(true);
      expect(result.nextCursorCode).toBe("beta");
    });

    it("maps OrganizationMembershipRequiredError during list to OrganizationAccessDeniedError", async () => {
      mockAuthorizationService.run.mockRejectedValue(
        new OrganizationMembershipRequiredError(orgId, "user-123"),
      );

      await expect(
        repository.list(
          {
            organizationId: orgId,
            limit: 20,
          },
          mockPrincipal,
        ),
      ).rejects.toThrow(OrganizationAccessDeniedError);
    });

    it("rethrows unknown errors during list", async () => {
      const genericError = new Error("Database timeout");
      mockAuthorizationService.run.mockRejectedValue(genericError);

      await expect(
        repository.list(
          {
            organizationId: orgId,
            limit: 20,
          },
          mockPrincipal,
        ),
      ).rejects.toThrow(genericError);
    });
  });
});
