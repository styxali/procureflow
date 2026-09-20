// ==============================================================================
// CreateOrganizationService
// Application use-case service orchestrating organization creation.
// Plain TypeScript class with zero framework decorators or HTTP awareness.
// ==============================================================================

import { Organization } from "../domain/organization.entity.js";
import type {
  CreateOrganizationParams,
  OrganizationRepository,
} from "./organization.repository.js";

export class CreateOrganizationService {
  constructor(private readonly repository: OrganizationRepository) {}

  /**
   * Executes organization creation through the repository port.
   */
  async execute(params: CreateOrganizationParams): Promise<Organization> {
    return this.repository.create(params);
  }
}
