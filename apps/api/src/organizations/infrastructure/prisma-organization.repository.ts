// ==============================================================================
// PrismaOrganizationRepository
// Persistence adapter implementing OrganizationRepository port using Prisma.
// Injects DATABASE_CLIENT directly without generic gateway mediation.
// ==============================================================================

import { Injectable, Inject } from "@nestjs/common";
import { Prisma, type PrismaClient } from "@procureflow/database";
import { DATABASE_CLIENT } from "../../database/database.tokens.js";
import { Organization } from "../domain/organization.entity.js";
import { OrganizationSlugConflictError } from "../domain/organization-slug-conflict.error.js";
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
   * Attempts a single direct insert into the organizations table.
   * Relies on PostgreSQL unique constraint atomicity; performs no pre-read or explicit transaction.
   */
  async create(params: CreateOrganizationParams): Promise<Organization> {
    try {
      const record = await this.client.organization.create({
        data: {
          slug: params.slug,
          name: params.name,
        },
      });

      return new Organization({
        id: record.id,
        slug: record.slug,
        name: record.name,
        createdAt: record.createdAt,
        updatedAt: record.updatedAt,
      });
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
