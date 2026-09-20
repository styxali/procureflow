import { Organization } from "./organization.entity.js";
import { OrganizationSlugConflictError } from "./organization-slug-conflict.error.js";

describe("Organization Domain", () => {
  it("creates an Organization entity instance with valid attributes", () => {
    const now = new Date();
    const org = new Organization({
      id: "0191f68e-5b23-7a91-912b-280145c2cf8e",
      slug: "solidstorm",
      name: "SolidStorm",
      createdAt: now,
      updatedAt: now,
    });

    expect(org.id).toBe("0191f68e-5b23-7a91-912b-280145c2cf8e");
    expect(org.slug).toBe("solidstorm");
    expect(org.name).toBe("SolidStorm");
    expect(org.createdAt).toBe(now);
    expect(org.updatedAt).toBe(now);
  });

  it("creates OrganizationSlugConflictError with formatted message and captured slug", () => {
    const error = new OrganizationSlugConflictError("solidstorm");

    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe("OrganizationSlugConflictError");
    expect(error.slug).toBe("solidstorm");
    expect(error.message).toBe("Organization with slug 'solidstorm' already exists");
  });
});
