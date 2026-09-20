// ==============================================================================
// TenantAccessService
// API tenancy gateway delegating to runInAuthorizedTenantTransaction.
// Ensures verified organization membership before running tenant operations.
// ==============================================================================

import { Injectable, Inject } from "@nestjs/common";
import {
  type PrismaClient,
  type Prisma,
  type AuthorizedTenantContext,
  runInAuthorizedTenantTransaction,
} from "@procureflow/database";
import { DATABASE_CLIENT } from "../database/database.tokens.js";
import { AuthenticatedPrincipal } from "../auth/authenticated-principal.js";

@Injectable()
export class TenantAccessService {
  constructor(
    @Inject(DATABASE_CLIENT)
    private readonly client: PrismaClient,
  ) {}

  /**
   * Executes an operation inside an authorized tenant transaction.
   * Verifies the principal's membership in organizationId before setting PostgreSQL RLS context.
   */
  async run<T>(
    principal: AuthenticatedPrincipal,
    organizationId: string,
    operation: (tx: Prisma.TransactionClient, context: AuthorizedTenantContext) => Promise<T>,
  ): Promise<T> {
    return runInAuthorizedTenantTransaction(
      this.client,
      {
        authIssuer: principal.authIssuer,
        authSubject: principal.authSubject,
        email: principal.email,
        displayName: principal.displayName,
      },
      organizationId,
      operation,
    );
  }
}
