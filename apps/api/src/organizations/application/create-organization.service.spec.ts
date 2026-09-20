import { Organization } from "../domain/organization.entity.js";
import { OrganizationSlugConflictError } from "../domain/organization-slug-conflict.error.js";
import { CreateOrganizationService } from "./create-organization.service.js";
import { AuthenticatedPrincipal } from "../../auth/authenticated-principal.js";
import type { OrganizationRepository } from "./organization.repository.js";

describe("CreateOrganizationService", () => {
  let mockCreate: jest.Mock;
  let mockRepository: OrganizationRepository;
  let service: CreateOrganizationService;
  const mockPrincipal = new AuthenticatedPrincipal({
    authIssuer: "https://auth.example.com",
    authSubject: "user-123",
  });

  beforeEach(() => {
    mockCreate = jest.fn();
    mockRepository = {
      create: mockCreate,
    };
    service = new CreateOrganizationService(mockRepository);
  });

  it("delegates creation directly to the repository port", async () => {
    const now = new Date();
    const expectedOrg = new Organization({
      id: "0191f68e-5b23-7a91-912b-280145c2cf8e",
      slug: "solidstorm",
      name: "SolidStorm",
      createdAt: now,
      updatedAt: now,
    });

    mockCreate.mockResolvedValue(expectedOrg);

    const result = await service.execute(
      {
        slug: "solidstorm",
        name: "SolidStorm",
      },
      mockPrincipal,
    );

    expect(mockCreate).toHaveBeenCalledTimes(1);
    expect(mockCreate).toHaveBeenCalledWith(
      {
        slug: "solidstorm",
        name: "SolidStorm",
      },
      mockPrincipal,
    );
    expect(result).toBe(expectedOrg);
  });

  it("propagates OrganizationSlugConflictError from repository", async () => {
    mockCreate.mockRejectedValue(new OrganizationSlugConflictError("solidstorm"));

    await expect(
      service.execute(
        {
          slug: "solidstorm",
          name: "SolidStorm",
        },
        mockPrincipal,
      ),
    ).rejects.toThrow(OrganizationSlugConflictError);
  });

  it("propagates any generic unexpected persistence error", async () => {
    mockCreate.mockRejectedValue(new Error("Unexpected DB outage"));

    await expect(
      service.execute(
        {
          slug: "solidstorm",
          name: "SolidStorm",
        },
        mockPrincipal,
      ),
    ).rejects.toThrow("Unexpected DB outage");
  });
});
