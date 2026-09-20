import { Prisma, type PrismaClient } from "@procureflow/database";
import { Organization } from "../domain/organization.entity.js";
import { OrganizationSlugConflictError } from "../domain/organization-slug-conflict.error.js";
import { AuthenticatedPrincipal } from "../../auth/authenticated-principal.js";
import { PrismaOrganizationRepository } from "./prisma-organization.repository.js";

describe("PrismaOrganizationRepository", () => {
  let mockTx: {
    $queryRaw: jest.Mock;
    user: { upsert: jest.Mock };
    organization: { create: jest.Mock };
    organizationMembership: { create: jest.Mock };
  };
  let mockPrisma: {
    $transaction: jest.Mock;
  };
  let repository: PrismaOrganizationRepository;

  const mockPrincipal = new AuthenticatedPrincipal({
    authIssuer: "https://auth.example.com",
    authSubject: "user-123",
    email: "alice@example.com",
    displayName: "Alice",
  });

  beforeEach(() => {
    mockTx = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      user: {
        upsert: jest.fn().mockResolvedValue({
          id: "0191f68e-5b23-7a91-912b-user00000001",
          authIssuer: "https://auth.example.com",
          authSubject: "user-123",
        }),
      },
      organization: {
        create: jest.fn(),
      },
      organizationMembership: {
        create: jest.fn().mockResolvedValue({}),
      },
    };

    mockPrisma = {
      $transaction: jest
        .fn()
        .mockImplementation(async (callback: (tx: unknown) => Promise<unknown>) => {
          return callback(mockTx);
        }),
    };

    repository = new PrismaOrganizationRepository(mockPrisma as unknown as PrismaClient);
  });

  it("creates organization and owner membership atomically inside transaction", async () => {
    const now = new Date();
    mockTx.organization.create.mockResolvedValue({
      id: "0191f68e-5b23-7a91-912b-280145c2cf8e",
      slug: "solidstorm",
      name: "SolidStorm",
      createdAt: now,
      updatedAt: now,
    });

    const result = await repository.create(
      {
        slug: "solidstorm",
        name: "SolidStorm",
      },
      mockPrincipal,
    );

    expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
    expect(mockTx.organization.create).toHaveBeenCalledWith({
      data: {
        slug: "solidstorm",
        name: "SolidStorm",
      },
    });
    expect(mockTx.organizationMembership.create).toHaveBeenCalledWith({
      data: {
        organizationId: "0191f68e-5b23-7a91-912b-280145c2cf8e",
        userId: "0191f68e-5b23-7a91-912b-user00000001",
        role: "OWNER",
      },
    });
    expect(result).toBeInstanceOf(Organization);
    expect(result.id).toBe("0191f68e-5b23-7a91-912b-280145c2cf8e");
    expect(result.slug).toBe("solidstorm");
    expect(result.name).toBe("SolidStorm");
    expect(result.createdAt).toBe(now);
    expect(result.updatedAt).toBe(now);
  });

  it("translates P2002 error with target ['slug'] into OrganizationSlugConflictError", async () => {
    const p2002Error = new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
      code: "P2002",
      clientVersion: "7.10.0",
      meta: { target: ["slug"] },
    });
    mockTx.organization.create.mockRejectedValue(p2002Error);

    await expect(
      repository.create(
        {
          slug: "solidstorm",
          name: "SolidStorm",
        },
        mockPrincipal,
      ),
    ).rejects.toThrow(OrganizationSlugConflictError);
  });

  it("translates P2002 error with target string 'slug' into OrganizationSlugConflictError", async () => {
    const p2002Error = new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
      code: "P2002",
      clientVersion: "7.10.0",
      meta: { target: "slug" },
    });
    mockTx.organization.create.mockRejectedValue(p2002Error);

    await expect(
      repository.create(
        {
          slug: "solidstorm",
          name: "SolidStorm",
        },
        mockPrincipal,
      ),
    ).rejects.toThrow(OrganizationSlugConflictError);
  });

  it("translates P2002 error with driverAdapterError index 'organizations_slug_key' into OrganizationSlugConflictError", async () => {
    const p2002Error = new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
      code: "P2002",
      clientVersion: "7.10.0",
      meta: {
        driverAdapterError: {
          cause: {
            originalCode: "23505",
            constraint: {
              index: "organizations_slug_key",
            },
            table: "organizations",
          },
        },
      },
    });
    mockTx.organization.create.mockRejectedValue(p2002Error);

    await expect(
      repository.create(
        {
          slug: "solidstorm",
          name: "SolidStorm",
        },
        mockPrincipal,
      ),
    ).rejects.toThrow(OrganizationSlugConflictError);
  });

  it("does not translate P2002 if target is not slug (propagates original error)", async () => {
    const otherP2002 = new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
      code: "P2002",
      clientVersion: "7.10.0",
      meta: { target: ["other_field"] },
    });
    mockTx.organization.create.mockRejectedValue(otherP2002);

    await expect(
      repository.create(
        {
          slug: "solidstorm",
          name: "SolidStorm",
        },
        mockPrincipal,
      ),
    ).rejects.toThrow(otherP2002);
  });

  it("propagates unknown persistence errors directly", async () => {
    const genericError = new Error("Connection pool timeout");
    mockTx.organization.create.mockRejectedValue(genericError);

    await expect(
      repository.create(
        {
          slug: "solidstorm",
          name: "SolidStorm",
        },
        mockPrincipal,
      ),
    ).rejects.toThrow(genericError);
  });
});
