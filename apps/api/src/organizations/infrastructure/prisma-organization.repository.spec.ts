import { Prisma, type PrismaClient } from "@procureflow/database";
import { Organization } from "../domain/organization.entity.js";
import { OrganizationSlugConflictError } from "../domain/organization-slug-conflict.error.js";
import { PrismaOrganizationRepository } from "./prisma-organization.repository.js";

describe("PrismaOrganizationRepository", () => {
  let mockPrisma: {
    organization: {
      create: jest.Mock;
      findUnique?: jest.Mock;
      findFirst?: jest.Mock;
      count?: jest.Mock;
      upsert?: jest.Mock;
    };
    $transaction?: jest.Mock;
  };
  let repository: PrismaOrganizationRepository;

  beforeEach(() => {
    mockPrisma = {
      organization: {
        create: jest.fn(),
      },
    };
    repository = new PrismaOrganizationRepository(mockPrisma as unknown as PrismaClient);
  });

  it("creates organization with direct single insert attempt", async () => {
    const now = new Date();
    mockPrisma.organization.create.mockResolvedValue({
      id: "0191f68e-5b23-7a91-912b-280145c2cf8e",
      slug: "solidstorm",
      name: "SolidStorm",
      createdAt: now,
      updatedAt: now,
    });

    const result = await repository.create({
      slug: "solidstorm",
      name: "SolidStorm",
    });

    expect(mockPrisma.organization.create).toHaveBeenCalledTimes(1);
    expect(mockPrisma.organization.create).toHaveBeenCalledWith({
      data: {
        slug: "solidstorm",
        name: "SolidStorm",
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
    mockPrisma.organization.create.mockRejectedValue(p2002Error);

    await expect(
      repository.create({
        slug: "solidstorm",
        name: "SolidStorm",
      }),
    ).rejects.toThrow(OrganizationSlugConflictError);

    await expect(
      repository.create({
        slug: "solidstorm",
        name: "SolidStorm",
      }),
    ).rejects.toMatchObject({
      slug: "solidstorm",
    });
  });

  it("translates P2002 error with target string 'slug' into OrganizationSlugConflictError", async () => {
    const p2002Error = new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
      code: "P2002",
      clientVersion: "7.10.0",
      meta: { target: "slug" },
    });
    mockPrisma.organization.create.mockRejectedValue(p2002Error);

    await expect(
      repository.create({
        slug: "solidstorm",
        name: "SolidStorm",
      }),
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
    mockPrisma.organization.create.mockRejectedValue(p2002Error);

    await expect(
      repository.create({
        slug: "solidstorm",
        name: "SolidStorm",
      }),
    ).rejects.toThrow(OrganizationSlugConflictError);
  });

  it("does not translate P2002 if target is not slug (propagates original error)", async () => {
    const otherP2002 = new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
      code: "P2002",
      clientVersion: "7.10.0",
      meta: { target: ["other_field"] },
    });
    mockPrisma.organization.create.mockRejectedValue(otherP2002);

    await expect(
      repository.create({
        slug: "solidstorm",
        name: "SolidStorm",
      }),
    ).rejects.toThrow(otherP2002);
  });

  it("propagates unknown persistence errors directly", async () => {
    const genericError = new Error("Connection pool timeout");
    mockPrisma.organization.create.mockRejectedValue(genericError);

    await expect(
      repository.create({
        slug: "solidstorm",
        name: "SolidStorm",
      }),
    ).rejects.toThrow(genericError);
  });
});
