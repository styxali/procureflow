import { ConflictException, HttpStatus } from "@nestjs/common";
import { CreateOrganizationService } from "../application/create-organization.service.js";
import { Organization } from "../domain/organization.entity.js";
import { OrganizationSlugConflictError } from "../domain/organization-slug-conflict.error.js";
import { AuthenticatedPrincipal } from "../../auth/authenticated-principal.js";
import { OrganizationsController } from "./organizations.controller.js";

describe("OrganizationsController", () => {
  let mockService: { execute: jest.Mock };
  let controller: OrganizationsController;
  const mockPrincipal = new AuthenticatedPrincipal({
    authIssuer: "https://auth.example.com",
    authSubject: "user-123",
  });

  beforeEach(() => {
    mockService = {
      execute: jest.fn(),
    };
    controller = new OrganizationsController(mockService as unknown as CreateOrganizationService);
  });

  it("creates organization and returns explicit public response with ISO timestamps", async () => {
    const fixedDate = new Date("2026-09-20T12:00:00.000Z");
    const domainOrg = new Organization({
      id: "0191f68e-5b23-7a91-912b-280145c2cf8e",
      slug: "solidstorm",
      name: "SolidStorm",
      createdAt: fixedDate,
      updatedAt: fixedDate,
    });

    mockService.execute.mockResolvedValue(domainOrg);

    const response = await controller.create(
      {
        slug: "solidstorm",
        name: "SolidStorm",
      },
      mockPrincipal,
    );

    expect(mockService.execute).toHaveBeenCalledTimes(1);
    expect(mockService.execute).toHaveBeenCalledWith(
      {
        slug: "solidstorm",
        name: "SolidStorm",
      },
      mockPrincipal,
    );

    expect(response).toEqual({
      id: "0191f68e-5b23-7a91-912b-280145c2cf8e",
      slug: "solidstorm",
      name: "SolidStorm",
      createdAt: "2026-09-20T12:00:00.000Z",
      updatedAt: "2026-09-20T12:00:00.000Z",
    });
  });

  it("maps OrganizationSlugConflictError to ConflictException (409) without leaking internals", async () => {
    mockService.execute.mockRejectedValue(new OrganizationSlugConflictError("solidstorm"));

    let thrownError: unknown;
    try {
      await controller.create(
        {
          slug: "solidstorm",
          name: "SolidStorm",
        },
        mockPrincipal,
      );
    } catch (error: unknown) {
      thrownError = error;
    }

    expect(thrownError).toBeInstanceOf(ConflictException);
    const conflictEx = thrownError as ConflictException;
    expect(conflictEx.getStatus()).toBe(HttpStatus.CONFLICT);

    const responseObj = conflictEx.getResponse() as Record<string, unknown>;
    expect(responseObj.statusCode).toBe(409);
    expect(responseObj.message).toBe("Organization slug 'solidstorm' is already in use");
    expect(responseObj.error).toBe("Conflict");

    // Verify zero sensitive leakages
    const responseStr = JSON.stringify(responseObj);
    expect(responseStr).not.toContain("Prisma");
    expect(responseStr).not.toContain("P2002");
    expect(responseStr).not.toContain("organizations_slug_key");
    expect(responseStr).not.toContain("SELECT");
    expect(responseStr).not.toContain("INSERT");
  });

  it("propagates unexpected errors without modification", async () => {
    const unexpected = new Error("Database timeout");
    mockService.execute.mockRejectedValue(unexpected);

    await expect(
      controller.create(
        {
          slug: "solidstorm",
          name: "SolidStorm",
        },
        mockPrincipal,
      ),
    ).rejects.toThrow(unexpected);
  });
});
