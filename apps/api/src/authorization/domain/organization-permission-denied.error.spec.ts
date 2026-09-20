import { OrganizationPermission } from "./organization-permission.js";
import { OrganizationPermissionDeniedError } from "./organization-permission-denied.error.js";

describe("OrganizationPermissionDeniedError", () => {
  it("initializes properties and message correctly", () => {
    const error = new OrganizationPermissionDeniedError(
      "org-123",
      "user-456",
      "MEMBER",
      OrganizationPermission.SupplierCreate,
    );

    expect(error.name).toBe("OrganizationPermissionDeniedError");
    expect(error.organizationId).toBe("org-123");
    expect(error.userId).toBe("user-456");
    expect(error.role).toBe("MEMBER");
    expect(error.permission).toBe(OrganizationPermission.SupplierCreate);
    expect(error.message).toContain(
      "User 'user-456' with role 'MEMBER' lacks permission 'supplier:create'",
    );
    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(OrganizationPermissionDeniedError);
  });
});
