import { OrganizationRole } from "@procureflow/database";
import { OrganizationPermission, roleHasPermission } from "./organization-permission.js";

describe("OrganizationPermission and roleHasPermission matrix", () => {
  describe("OWNER role", () => {
    it("allows supplier:read", () => {
      expect(roleHasPermission(OrganizationRole.OWNER, OrganizationPermission.SupplierRead)).toBe(
        true,
      );
    });

    it("allows supplier:create", () => {
      expect(roleHasPermission(OrganizationRole.OWNER, OrganizationPermission.SupplierCreate)).toBe(
        true,
      );
    });

    it("allows membership:invite", () => {
      expect(
        roleHasPermission(OrganizationRole.OWNER, OrganizationPermission.MembershipInvite),
      ).toBe(true);
    });
  });

  describe("MEMBER role", () => {
    it("allows supplier:read", () => {
      expect(roleHasPermission(OrganizationRole.MEMBER, OrganizationPermission.SupplierRead)).toBe(
        true,
      );
    });

    it("denies supplier:create", () => {
      expect(
        roleHasPermission(OrganizationRole.MEMBER, OrganizationPermission.SupplierCreate),
      ).toBe(false);
    });

    it("denies membership:invite", () => {
      expect(
        roleHasPermission(OrganizationRole.MEMBER, OrganizationPermission.MembershipInvite),
      ).toBe(false);
    });
  });

  describe("Unknown role", () => {
    it("denies all permissions for unknown role string", () => {
      expect(
        roleHasPermission(
          "GUEST" as unknown as OrganizationRole,
          OrganizationPermission.SupplierRead,
        ),
      ).toBe(false);
      expect(
        roleHasPermission(
          "ADMIN" as unknown as OrganizationRole,
          OrganizationPermission.SupplierCreate,
        ),
      ).toBe(false);
      expect(
        roleHasPermission(
          "" as unknown as OrganizationRole,
          OrganizationPermission.MembershipInvite,
        ),
      ).toBe(false);
    });
  });
});
