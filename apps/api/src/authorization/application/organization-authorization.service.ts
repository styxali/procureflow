// ==============================================================================
// OrganizationAuthorizationService
// Centralized enterprise authorization boundary enforcing the operation permission matrix.
// Composes with TenantAccessService within a single interactive PostgreSQL transaction.
// ==============================================================================

import { Injectable } from "@nestjs/common";
import { type Prisma, type User, type OrganizationMembership } from "@procureflow/database";
import { TenantAccessService } from "../../tenancy/tenant-access.service.js";
import { type AuthenticatedPrincipal } from "../../auth/authenticated-principal.js";
import {
  type OrganizationPermission,
  roleHasPermission,
} from "../domain/organization-permission.js";
import { OrganizationPermissionDeniedError } from "../domain/organization-permission-denied.error.js";

export interface AuthorizedExecutionContext {
  readonly transaction: Prisma.TransactionClient;
  readonly user: User;
  readonly membership: OrganizationMembership;
}

@Injectable()
export class OrganizationAuthorizationService {
  constructor(private readonly tenantAccessService: TenantAccessService) {}

  /**
   * Runs an operation inside a verified tenant transaction after enforcing permission checks.
   *
   * Flow:
   * 1. Membership verification via TenantAccessService (missing -> OrganizationMembershipRequiredError / 404).
   * 2. Transaction-local tenant context (app.current_organization_id) established.
   * 3. In-transaction permission evaluation using verified membership.role.
   * 4. If denied -> OrganizationPermissionDeniedError (403).
   * 5. If allowed -> protected operation executes within the SAME interactive transaction and RLS.
   */
  async run<T>(
    principal: AuthenticatedPrincipal,
    organizationId: string,
    permission: OrganizationPermission,
    operation: (context: AuthorizedExecutionContext) => Promise<T>,
  ): Promise<T> {
    return this.tenantAccessService.run(
      principal,
      organizationId,
      async (tx, { user, membership }) => {
        if (!roleHasPermission(membership.role, permission)) {
          throw new OrganizationPermissionDeniedError(
            organizationId,
            user.id,
            membership.role,
            permission,
          );
        }

        return operation({ transaction: tx, user, membership });
      },
    );
  }
}
