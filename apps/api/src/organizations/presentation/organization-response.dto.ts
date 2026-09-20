// ==============================================================================
// OrganizationResponse
// Public serialized representation of an Organization returned from the API.
// ==============================================================================

import { Organization } from "../domain/organization.entity.js";

export interface OrganizationResponse {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/**
 * Maps internal domain Organization entity to explicit public HTTP response shape.
 */
export function toOrganizationResponse(org: Organization): OrganizationResponse {
  return {
    id: org.id,
    slug: org.slug,
    name: org.name,
    createdAt: org.createdAt.toISOString(),
    updatedAt: org.updatedAt.toISOString(),
  };
}
