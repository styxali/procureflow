// ==============================================================================
// OrganizationSlugConflictError
// Domain error thrown when attempting to create an organization whose slug
// already exists in the persistent store.
// ==============================================================================

export class OrganizationSlugConflictError extends Error {
  readonly slug: string;

  constructor(slug: string) {
    super(`Organization with slug '${slug}' already exists`);
    this.name = "OrganizationSlugConflictError";
    this.slug = slug;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}
