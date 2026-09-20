// ==============================================================================
// OrganizationPermissionDeniedError
// Domain error thrown when an authenticated member lacks the required permission.
// Maps strictly to HTTP 403 Forbidden.
// ==============================================================================

import { OrganizationPermission } from "./organization-permission.js";

export class OrganizationPermissionDeniedError extends Error {
  public readonly organizationId: string;
  public readonly userId: string;
  public readonly role: string;
  public readonly permission: OrganizationPermission;

  constructor(
    organizationId: string,
    userId: string,
    role: string,
    permission: OrganizationPermission,
  ) {
    super(
      `User '${userId}' with role '${role}' lacks permission '${permission}' in organization '${organizationId}'`,
    );
    this.name = "OrganizationPermissionDeniedError";
    this.organizationId = organizationId;
    this.userId = userId;
    this.role = role;
    this.permission = permission;
    Object.setPrototypeOf(this, OrganizationPermissionDeniedError.prototype);
  }
}
