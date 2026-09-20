// ==============================================================================
// PrismaOrganizationRepository
// Persistence adapter implementing OrganizationRepository port using Prisma.
// Injects DATABASE_CLIENT directly without generic gateway mediation.
// ==============================================================================

import { Injectable, Inject } from "@nestjs/common";
import { Prisma, type PrismaClient, runInAuthenticatedTransaction } from "@procureflow/database";
import { DATABASE_CLIENT } from "../../database/database.tokens.js";
import { Organization } from "../domain/organization.entity.js";
import { OrganizationSlugConflictError } from "../domain/organization-slug-conflict.error.js";
import { AuthenticatedPrincipal } from "../../auth/authenticated-principal.js";
import type {
  CreateOrganizationParams,
  OrganizationRepository,
} from "../application/organization.repository.js";

@Injectable()
export class PrismaOrganizationRepository implements OrganizationRepository {
  constructor(
    @Inject(DATABASE_CLIENT)
    private readonly client: PrismaClient,
  ) {}

  /**
   * Atomically provisions the creator User, inserts the organization, and establishes
   * the creator's OWNER membership within a single PostgreSQL interactive transaction.
   */
  async create(
    params: CreateOrganizationParams,
    principal: AuthenticatedPrincipal,
  ): Promise<Organization> {
    try {
      return await runInAuthenticatedTransaction(
        this.client,
        {
          authIssuer: principal.authIssuer,
          authSubject: principal.authSubject,
          email: principal.email,
          displayName: principal.displayName,
        },
        async (tx, user) => {
          const record = await tx.organization.create({
            data: {
              slug: params.slug,
              name: params.name,
            },
          });

          await tx.organizationMembership.create({
            data: {
              organizationId: record.id,
              userId: user.id,
              role: "OWNER",
            },
          });

          return new Organization({
            id: record.id,
            slug: record.slug,
            name: record.name,
            createdAt: record.createdAt,
            updatedAt: record.updatedAt,
          });
        },
      );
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
                  table?: string;
                };
              };
            }
          | undefined;

        const target = meta?.target;
        const adapterIndex = meta?.driverAdapterError?.cause?.constraint?.index;

        const isSlugTarget =
          (Array.isArray(target) && target.includes("slug")) ||
          target === "slug" ||
          adapterIndex === "organizations_slug_key";

        if (isSlugTarget) {
          throw new OrganizationSlugConflictError(params.slug);
        }
      }

      throw error;
    }
  }
}
