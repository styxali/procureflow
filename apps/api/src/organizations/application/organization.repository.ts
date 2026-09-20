// ==============================================================================
// OrganizationRepository Port
// Abstract persistence port contract for Organization aggregate persistence.
// Free of database-specific and driver-specific vocabulary.
// ==============================================================================

import { Organization } from "../domain/organization.entity.js";

export interface CreateOrganizationParams {
  readonly slug: string;
  readonly name: string;
}

export interface OrganizationRepository {
  create(params: CreateOrganizationParams): Promise<Organization>;
}

export const ORGANIZATION_REPOSITORY = Symbol("ORGANIZATION_REPOSITORY");
