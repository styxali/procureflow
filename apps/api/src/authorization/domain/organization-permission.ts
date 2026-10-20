// ==============================================================================
// OrganizationPermission
// Domain enumeration of authorized tenant operations and role-permission evaluation.
// ==============================================================================

import { OrganizationRole } from "@procureflow/database";

export enum OrganizationPermission {
  SupplierRead = "supplier:read",
  SupplierCreate = "supplier:create",
  SupplierUpdate = "supplier:update",
  MembershipInvite = "membership:invite",
}

/**
 * Evaluates whether an organization role possesses a requested permission.
 * Matrix:
 * OWNER:  supplier:read (yes), supplier:create (yes), membership:invite (yes)
 * MEMBER: supplier:read (yes), supplier:create (no),  membership:invite (no)
 */
export function roleHasPermission(
  role: OrganizationRole,
  permission: OrganizationPermission,
): boolean {
  if (role === OrganizationRole.OWNER) {
    return (
      permission === OrganizationPermission.SupplierRead ||
      permission === OrganizationPermission.SupplierCreate ||
      permission === OrganizationPermission.SupplierUpdate ||
      permission === OrganizationPermission.MembershipInvite
    );
  }

  if (role === OrganizationRole.MEMBER) {
    return permission === OrganizationPermission.SupplierRead;
  }

  return false;
}
