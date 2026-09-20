// ==============================================================================
// PrismaInvitationRepository
// Infrastructure implementation of the InvitationRepository port.
// Executes invitation creation inside verified interactive transactions using
// OrganizationAuthorizationService (requiring MembershipInvite permission).
// Executes invitation acceptance inside authenticated transactions with row-level
// locking (FOR UPDATE) to guarantee atomic single-use and race resistance.
// ==============================================================================

import { Injectable, Inject } from "@nestjs/common";
import {
  Prisma,
  type PrismaClient,
  runInAuthenticatedTransaction,
  setTransactionLocalInvitationId,
  OrganizationMembershipRequiredError,
} from "@procureflow/database";
import { DATABASE_CLIENT } from "../../database/database.tokens.js";
import { type AuthenticatedPrincipal } from "../../auth/authenticated-principal.js";
import { OrganizationAuthorizationService } from "../../authorization/application/organization-authorization.service.js";
import { OrganizationPermission } from "../../authorization/domain/organization-permission.js";
import { OrganizationAccessDeniedError } from "../domain/organization-access-denied.error.js";
import { InvitationConflictError } from "../domain/invitation-conflict.error.js";
import { InvitationNotFoundError } from "../domain/invitation-not-found.error.js";
import {
  type InvitationRepository,
  type CreateInvitationPersistenceParams,
  type CreatedInvitationPersistenceResult,
  type AcceptedInvitationPersistenceResult,
} from "../application/invitation.repository.js";

interface InvitationRow {
  id: string;
  organization_id: string;
  invited_email: string;
  role: string;
  expires_at: Date;
  accepted_at: Date | null;
  revoked_at: Date | null;
}

@Injectable()
export class PrismaInvitationRepository implements InvitationRepository {
  constructor(
    @Inject(DATABASE_CLIENT)
    private readonly client: PrismaClient,
    private readonly authorizationService: OrganizationAuthorizationService,
  ) {}

  async createInvitation(
    params: CreateInvitationPersistenceParams,
    principal: AuthenticatedPrincipal,
  ): Promise<CreatedInvitationPersistenceResult> {
    try {
      return await this.authorizationService.run(
        principal,
        params.organizationId,
        OrganizationPermission.MembershipInvite,
        async ({ transaction: tx, user }) => {
          // 1. Revoke any matching expired active invitation(s) for same org and email
          await tx.$executeRaw(
            Prisma.sql`UPDATE "organization_invitations"
            SET "revoked_at" = CURRENT_TIMESTAMP
            WHERE "organization_id" = ${params.organizationId}::uuid
              AND lower("invited_email") = lower(${params.invitedEmail})
              AND "accepted_at" IS NULL
              AND "revoked_at" IS NULL
              AND "expires_at" <= CURRENT_TIMESTAMP`,
          );

          // 2. Insert new invitation with token hash only
          try {
            const record = await tx.organizationInvitation.create({
              data: {
                organizationId: params.organizationId,
                invitedEmail: params.invitedEmail,
                role: "MEMBER",
                tokenHash: params.tokenHash,
                createdByUserId: user.id,
                expiresAt: params.expiresAt,
              },
            });

            return {
              id: record.id,
              organizationId: record.organizationId,
              invitedEmail: record.invitedEmail,
              role: record.role,
              expiresAt: record.expiresAt,
            };
          } catch (error: unknown) {
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
              const meta = error.meta as
                | {
                    target?: unknown;
                    driverAdapterError?: {
                      cause?: {
                        constraint?: {
                          index?: string;
                        };
                      };
                    };
                  }
                | undefined;

              const target = meta?.target;
              const adapterIndex = meta?.driverAdapterError?.cause?.constraint?.index;

              const isConflict =
                adapterIndex === "organization_invitations_active_email_key" ||
                (Array.isArray(target) &&
                  (target.includes("organization_id") ||
                    target.includes("invited_email") ||
                    target.includes("invitedEmail")));

              if (isConflict) {
                throw new InvitationConflictError(params.invitedEmail);
              }
            }

            throw error;
          }
        },
      );
    } catch (error: unknown) {
      if (error instanceof OrganizationMembershipRequiredError) {
        throw new OrganizationAccessDeniedError();
      }
      throw error;
    }
  }

  async acceptInvitation(
    tokenHash: string,
    principal: AuthenticatedPrincipal,
  ): Promise<AcceptedInvitationPersistenceResult> {
    return await runInAuthenticatedTransaction(
      this.client,
      {
        authIssuer: principal.authIssuer,
        authSubject: principal.authSubject,
        email: principal.email,
        emailVerified: principal.emailVerified,
        displayName: principal.displayName,
      },
      async (tx, user) => {
        // 1. Lock the invitation row FOR UPDATE
        // Invitee RLS policy ensures row is only visible if lower(invited_email) == lower(current_verified_email)
        const rows = await tx.$queryRaw<InvitationRow[]>(
          Prisma.sql`SELECT "id", "organization_id", "invited_email", "role", "expires_at", "accepted_at", "revoked_at"
          FROM "organization_invitations"
          WHERE "token_hash" = ${tokenHash}
          FOR UPDATE`,
        );

        const invitation = rows[0];
        if (!invitation) {
          throw new InvitationNotFoundError();
        }

        // 2. Validate row state
        const now = Date.now();
        const isExpired = new Date(invitation.expires_at).getTime() <= now;
        const isAccepted = invitation.accepted_at !== null;
        const isRevoked = invitation.revoked_at !== null;
        const emailMatches =
          typeof principal.email === "string" &&
          invitation.invited_email.toLowerCase() === principal.email.toLowerCase();

        if (isExpired || isAccepted || isRevoked || !emailMatches) {
          throw new InvitationNotFoundError();
        }

        // 3. Set transaction-local invitation ID to authorize MEMBER membership insert
        await setTransactionLocalInvitationId(tx, invitation.id);

        // 4. Create MEMBER membership
        const membership = await tx.organizationMembership.create({
          data: {
            organizationId: invitation.organization_id,
            userId: user.id,
            role: "MEMBER",
          },
        });

        // 5. Mark invitation as accepted
        await tx.organizationInvitation.update({
          where: { id: invitation.id },
          data: {
            acceptedAt: new Date(),
            acceptedByUserId: user.id,
          },
        });

        return {
          organizationId: membership.organizationId,
          userId: membership.userId,
          role: membership.role,
          createdAt: membership.createdAt,
        };
      },
    );
  }
}
