// ==============================================================================
// OrganizationAccessDeniedError
// Thrown when an organization is not accessible to the authenticated principal
// (either because the organization does not exist or caller is not a member).
// Prevents tenant existence leakage by mapping to a consistent HTTP 404 response.
// ==============================================================================

export class OrganizationAccessDeniedError extends Error {
  constructor(message = "Organization not found.") {
    super(message);
    this.name = "OrganizationAccessDeniedError";
    Object.setPrototypeOf(this, OrganizationAccessDeniedError.prototype);
  }
}
