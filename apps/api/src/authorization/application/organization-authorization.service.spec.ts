import { Test, TestingModule } from "@nestjs/testing";
import { type Prisma, type User, type OrganizationMembership } from "@procureflow/database";
import { OrganizationAuthorizationService } from "./organization-authorization.service.js";
import { TenantAccessService } from "../../tenancy/tenant-access.service.js";
import { AuthenticatedPrincipal } from "../../auth/authenticated-principal.js";
import { OrganizationPermission } from "../domain/organization-permission.js";
import { OrganizationPermissionDeniedError } from "../domain/organization-permission-denied.error.js";

describe("OrganizationAuthorizationService", () => {
  let service: OrganizationAuthorizationService;
  let mockTenantAccessService: { run: jest.Mock };

  const mockPrincipal = new AuthenticatedPrincipal({
    authIssuer: "https://auth.example.com",
    authSubject: "user-123",
  });

  const orgId = "01923456-789a-7bc0-8def-0123456789ab";

  const mockUser: User = {
    id: "01923456-789a-7bc0-8def-0123456789ac",
    authIssuer: mockPrincipal.authIssuer,
    authSubject: mockPrincipal.authSubject,
    email: "user@example.com",
    displayName: "Test User",
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(async () => {
    mockTenantAccessService = {
      run: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrganizationAuthorizationService,
        {
          provide: TenantAccessService,
          useValue: mockTenantAccessService,
        },
      ],
    }).compile();

    service = module.get<OrganizationAuthorizationService>(OrganizationAuthorizationService);
  });

  it("executes operation when role possesses permission", async () => {
    const mockMembership: OrganizationMembership = {
      id: "01923456-789a-7bc0-8def-0123456789ad",
      organizationId: orgId,
      userId: mockUser.id,
      role: "OWNER",
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const mockTx = {} as Prisma.TransactionClient;

    mockTenantAccessService.run.mockImplementation(
      async (
        _principal: unknown,
        _orgId: unknown,
        op: (
          tx: Prisma.TransactionClient,
          ctx: { user: User; membership: OrganizationMembership },
        ) => Promise<unknown>,
      ) => {
        return op(mockTx, { user: mockUser, membership: mockMembership });
      },
    );

    const operation = jest.fn().mockResolvedValue("operation-success");

    const result = await service.run(
      mockPrincipal,
      orgId,
      OrganizationPermission.SupplierCreate,
      operation,
    );

    expect(result).toBe("operation-success");
    expect(mockTenantAccessService.run).toHaveBeenCalledWith(
      mockPrincipal,
      orgId,
      expect.any(Function),
    );
    expect(operation).toHaveBeenCalledWith({
      transaction: mockTx,
      user: mockUser,
      membership: mockMembership,
    });
  });

  it("throws OrganizationPermissionDeniedError when role lacks permission", async () => {
    const mockMembership: OrganizationMembership = {
      id: "01923456-789a-7bc0-8def-0123456789ad",
      organizationId: orgId,
      userId: mockUser.id,
      role: "MEMBER",
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const mockTx = {} as Prisma.TransactionClient;

    mockTenantAccessService.run.mockImplementation(
      async (
        _principal: unknown,
        _orgId: unknown,
        op: (
          tx: Prisma.TransactionClient,
          ctx: { user: User; membership: OrganizationMembership },
        ) => Promise<unknown>,
      ) => {
        return op(mockTx, { user: mockUser, membership: mockMembership });
      },
    );

    const operation = jest.fn();

    await expect(
      service.run(mockPrincipal, orgId, OrganizationPermission.SupplierCreate, operation),
    ).rejects.toThrow(OrganizationPermissionDeniedError);

    expect(operation).not.toHaveBeenCalled();
  });

  it("propagates error from tenantAccessService when membership is missing", async () => {
    mockTenantAccessService.run.mockRejectedValue(new Error("Membership not found"));

    const operation = jest.fn();

    await expect(
      service.run(mockPrincipal, orgId, OrganizationPermission.SupplierRead, operation),
    ).rejects.toThrow("Membership not found");

    expect(operation).not.toHaveBeenCalled();
  });
});
