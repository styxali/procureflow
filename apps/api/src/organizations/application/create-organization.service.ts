// ==============================================================================
// CreateOrganizationService
// Application use-case service orchestrating organization creation.
// Plain TypeScript class with zero framework decorators or HTTP awareness.
// ==============================================================================

import { Organization } from "../domain/organization.entity.js";
import { AuthenticatedPrincipal } from "../../auth/authenticated-principal.js";
import type {
  CreateOrganizationParams,
  OrganizationRepository,
} from "./organization.repository.js";

export class CreateOrganizationService {
  constructor(private readonly repository: OrganizationRepository) {}

  /**
   * Executes organization creation through the repository port with creator principal.
   */
  async execute(
    params: CreateOrganizationParams,
    principal: AuthenticatedPrincipal,
  ): Promise<Organization> {
    return this.repository.create(params, principal);
  }
}
