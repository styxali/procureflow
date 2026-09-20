// ==============================================================================
// Authenticated & Authorized Tenant Transaction Helpers
// Executes operations within a single interactive PostgreSQL transaction with
// transaction-local auth, user, and tenant contexts.
// ==============================================================================

import {
  Prisma,
  type PrismaClient,
  type User,
  type OrganizationMembership,
} from "./generated/prisma/client.js";

export type DatabaseClientLike = PrismaClient | { readonly prisma: PrismaClient };

export interface AuthenticatedIdentity {
  readonly authIssuer: string;
  readonly authSubject: string;
  readonly email?: string | null;
  readonly emailVerified?: boolean | null;
  readonly displayName?: string | null;
}

export class OrganizationMembershipRequiredError extends Error {
  public readonly organizationId: string;
  public readonly userId: string;

  constructor(organizationId: string, userId: string) {
    super(`User '${userId}' is not an authorized member of organization '${organizationId}'`);
    this.name = "OrganizationMembershipRequiredError";
    this.organizationId = organizationId;
    this.userId = userId;
    Object.setPrototypeOf(this, OrganizationMembershipRequiredError.prototype);
  }
}

export interface AuthenticatedTransactionOptions {
  readonly maxWait?: number;
  readonly timeout?: number;
  readonly isolationLevel?: Prisma.TransactionIsolationLevel;
}

export interface AuthorizedTenantContext {
  readonly user: User;
  readonly membership: OrganizationMembership;
}

/**
 * Runs an operation inside an interactive PostgreSQL transaction scoped to the
 * authenticated identity. Provisions/upserts the User record and sets transaction-local
 * context variables:
 * - app.current_auth_issuer
 * - app.current_auth_subject
 * - app.current_user_id
 */
export async function runInAuthenticatedTransaction<T>(
  client: DatabaseClientLike,
  identity: AuthenticatedIdentity,
  operation: (tx: Prisma.TransactionClient, user: User) => Promise<T>,
  options?: AuthenticatedTransactionOptions,
): Promise<T> {
  if (!client) {
    throw new Error("Database client must be provided");
  }
  if (
    !identity ||
    typeof identity.authIssuer !== "string" ||
    identity.authIssuer.trim().length === 0
  ) {
    throw new Error("identity.authIssuer must be a non-empty string");
  }
  if (typeof identity.authSubject !== "string" || identity.authSubject.trim().length === 0) {
    throw new Error("identity.authSubject must be a non-empty string");
  }
  if (typeof operation !== "function") {
    throw new Error("Operation must be a function");
  }

  const prisma: PrismaClient = "prisma" in client ? client.prisma : client;
  const issuer = identity.authIssuer.trim();
  const subject = identity.authSubject.trim();

  return await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    // 1. Set transaction-local auth issuer and subject
    await tx.$queryRaw(
      Prisma.sql`SELECT set_config('app.current_auth_issuer', ${issuer}, true), set_config('app.current_auth_subject', ${subject}, true)`,
    );

    // 2. Upsert/provision User record by (authIssuer, authSubject)
    const updateData: { email?: string | null; displayName?: string | null } = {};
    if (identity.email !== undefined) {
      updateData.email = identity.email;
    }
    if (identity.displayName !== undefined) {
      updateData.displayName = identity.displayName;
    }

    const user = await tx.user.upsert({
      where: {
        authIssuer_authSubject: {
          authIssuer: issuer,
          authSubject: subject,
        },
      },
      create: {
        authIssuer: issuer,
        authSubject: subject,
        email: identity.email ?? null,
        displayName: identity.displayName ?? null,
      },
      update: updateData,
    });

    // 3. Set transaction-local current_user_id
    await tx.$queryRaw(Prisma.sql`SELECT set_config('app.current_user_id', ${user.id}, true)`);

    // 4. Set transaction-local current_verified_email (fail-closed if unverified or missing)
    const isVerified = identity.emailVerified === true;
    const verifiedEmail =
      isVerified && typeof identity.email === "string" && identity.email.trim().length > 0
        ? identity.email.trim().toLowerCase()
        : "";

    await tx.$queryRaw(
      Prisma.sql`SELECT set_config('app.current_verified_email', ${verifiedEmail}, true)`,
    );

    // 5. Execute operation using the transaction client
    return await operation(tx, user);
  }, options);
}

/**
 * Sets transaction-local app.current_invitation_id during membership invitation acceptance.
 */
export async function setTransactionLocalInvitationId(
  tx: Prisma.TransactionClient,
  invitationId: string,
): Promise<void> {
  await tx.$queryRaw(
    Prisma.sql`SELECT set_config('app.current_invitation_id', ${invitationId}, true)`,
  );
}

/**
 * Runs an operation inside an authenticated transaction with verified organization membership.
 * Verifies that the internal User is an active member of the requested organization before
 * setting the transaction-local `app.current_organization_id`.
 */
export async function runInAuthorizedTenantTransaction<T>(
  client: DatabaseClientLike,
  identity: AuthenticatedIdentity,
  organizationId: string,
  operation: (tx: Prisma.TransactionClient, context: AuthorizedTenantContext) => Promise<T>,
  options?: AuthenticatedTransactionOptions,
): Promise<T> {
  if (typeof organizationId !== "string" || organizationId.trim().length === 0) {
    throw new Error("organizationId must be a non-empty string");
  }

  const trimmedOrgId = organizationId.trim();

  return await runInAuthenticatedTransaction(
    client,
    identity,
    async (tx: Prisma.TransactionClient, user: User) => {
      // 1. Verify organization membership for user and organization
      const membership = await tx.organizationMembership.findUnique({
        where: {
          organizationId_userId: {
            organizationId: trimmedOrgId,
            userId: user.id,
          },
        },
      });

      if (!membership) {
        throw new OrganizationMembershipRequiredError(trimmedOrgId, user.id);
      }

      // 2. ONLY AFTER membership verification: set transaction-local organization tenant context
      await tx.$queryRaw(
        Prisma.sql`SELECT set_config('app.current_organization_id', ${trimmedOrgId}, true)`,
      );

      // 3. Execute tenant operation with verified context
      return await operation(tx, { user, membership });
    },
    options,
  );
}
