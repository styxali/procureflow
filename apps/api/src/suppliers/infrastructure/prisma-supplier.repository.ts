// ==============================================================================
// PrismaSupplierRepository
// Infrastructure implementation of the SupplierRepository port.
// Executes all persistence operations through TenantAccessService inside verified
// tenant transactions with explicit organizationId predicates and PostgreSQL RLS.
// ==============================================================================

import { Injectable } from "@nestjs/common";
import { Prisma, OrganizationMembershipRequiredError } from "@procureflow/database";
import { type AuthenticatedPrincipal } from "../../auth/authenticated-principal.js";
import { OrganizationAuthorizationService } from "../../authorization/application/organization-authorization.service.js";
import { OrganizationPermission } from "../../authorization/domain/organization-permission.js";
import { Supplier } from "../domain/supplier.entity.js";
import { SupplierCodeConflictError } from "../domain/supplier-code-conflict.error.js";
import { OrganizationAccessDeniedError } from "../domain/organization-access-denied.error.js";
import {
  type SupplierRepository,
  type CreateSupplierParams,
  type ListSuppliersOptions,
  type ListSuppliersResult,
} from "../application/supplier.repository.js";

@Injectable()
export class PrismaSupplierRepository implements SupplierRepository {
  constructor(private readonly authorizationService: OrganizationAuthorizationService) {}

  async create(params: CreateSupplierParams, principal: AuthenticatedPrincipal): Promise<Supplier> {
    try {
      return await this.authorizationService.run(
        principal,
        params.organizationId,
        OrganizationPermission.SupplierCreate,
        async ({ transaction: tx }) => {
          try {
            const record = await tx.supplier.create({
              data: {
                organizationId: params.organizationId,
                code: params.code,
                name: params.name,
              },
            });

            return new Supplier({
              id: record.id,
              organizationId: record.organizationId,
              code: record.code,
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
                      };
                    };
                  }
                | undefined;

              const target = meta?.target;
              const adapterIndex = meta?.driverAdapterError?.cause?.constraint?.index;

              const isSupplierCodeTarget =
                adapterIndex === "suppliers_organization_code_key" ||
                adapterIndex === "suppliers_organization_id_code_key" ||
                (Array.isArray(target) && target.includes("code")) ||
                target === "code";

              if (isSupplierCodeTarget) {
                throw new SupplierCodeConflictError(params.code);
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

  async list(
    options: ListSuppliersOptions,
    principal: AuthenticatedPrincipal,
  ): Promise<ListSuppliersResult> {
    try {
      return await this.authorizationService.run(
        principal,
        options.organizationId,
        OrganizationPermission.SupplierRead,
        async ({ transaction: tx }) => {
          const where: Prisma.SupplierWhereInput = {
            organizationId: options.organizationId,
          };

          if (options.cursor) {
            where.code = {
              gt: options.cursor.code,
            };
          }

          const records = await tx.supplier.findMany({
            where,
            orderBy: {
              code: "asc",
            },
            take: options.limit + 1,
          });

          const hasMore = records.length > options.limit;
          const returnedRecords = hasMore ? records.slice(0, options.limit) : records;

          const items = returnedRecords.map(
            (record) =>
              new Supplier({
                id: record.id,
                organizationId: record.organizationId,
                code: record.code,
                name: record.name,
                createdAt: record.createdAt,
                updatedAt: record.updatedAt,
              }),
          );

          const lastItem = items[items.length - 1];
          const nextCursorCode = hasMore && lastItem ? lastItem.code : null;

          return {
            items,
            hasMore,
            nextCursorCode,
          };
        },
      );
    } catch (error: unknown) {
      if (error instanceof OrganizationMembershipRequiredError) {
        throw new OrganizationAccessDeniedError();
      }
      throw error;
    }
  }
}
