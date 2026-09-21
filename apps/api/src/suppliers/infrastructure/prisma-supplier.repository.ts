// ==============================================================================
// PrismaSupplierRepository
// Infrastructure implementation of the SupplierRepository port.
// Executes all persistence operations through OrganizationAuthorizationService
// inside verified tenant transactions with PostgreSQL RLS.
// Supplier creation is idempotency-guarded and audit-logged atomically
// within the same transaction.
// ==============================================================================

import { Injectable } from "@nestjs/common";
import { Prisma, OrganizationMembershipRequiredError } from "@procureflow/database";
import { type AuthenticatedPrincipal } from "../../auth/authenticated-principal.js";
import { OrganizationAuthorizationService } from "../../authorization/application/organization-authorization.service.js";
import { OrganizationPermission } from "../../authorization/domain/organization-permission.js";
import { IdempotencyService } from "../../idempotency/application/idempotency.service.js";
import { AuditService } from "../../audit/application/audit.service.js";
import {
  computeRequestFingerprint,
  computeKeyHash,
} from "../../idempotency/application/request-fingerprint.js";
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
  constructor(
    private readonly authorizationService: OrganizationAuthorizationService,
    private readonly idempotencyService: IdempotencyService,
    private readonly auditService: AuditService,
  ) {}

  async create(params: CreateSupplierParams, principal: AuthenticatedPrincipal): Promise<Supplier> {
    try {
      return await this.authorizationService.run(
        principal,
        params.organizationId,
        OrganizationPermission.SupplierCreate,
        async ({ transaction: tx, user }) => {
          const keyHash = computeKeyHash(params.idempotencyKey);
          const requestFingerprint = computeRequestFingerprint({
            organizationId: params.organizationId,
            code: params.code,
            name: params.name,
          });

          const outcome = await this.idempotencyService.execute(
            tx,
            {
              organizationId: params.organizationId,
              actorUserId: user.id,
              operation: "supplier.create.v1",
              idempotencyKey: params.idempotencyKey,
              keyHash,
              requestFingerprint,
            },
            async (idempotencyRecordId: string) => {
              // Business logic: create supplier within the same transaction.
              const record = await this.createSupplierRecord(tx, params);

              const supplier = new Supplier({
                id: record.id,
                organizationId: record.organizationId,
                code: record.code,
                name: record.name,
                createdAt: record.createdAt,
                updatedAt: record.updatedAt,
              });

              // Audit within the same transaction.
              await this.auditService.record(tx, {
                organizationId: params.organizationId,
                actorUserId: user.id,
                action: "supplier.created",
                resourceType: "supplier",
                resourceId: supplier.id,
                metadata: { code: params.code, name: params.name },
                idempotencyRecordId,
              });

              return {
                statusCode: 201,
                body: {
                  id: supplier.id,
                  organizationId: supplier.organizationId,
                  code: supplier.code,
                  name: supplier.name,
                  createdAt: supplier.createdAt.toISOString(),
                  updatedAt: supplier.updatedAt.toISOString(),
                },
              };
            },
          );

          // Reconstruct Supplier entity from outcome body (works for both new and replay).
          const body = outcome.body as {
            id: string;
            organizationId: string;
            code: string;
            name: string;
            createdAt: string;
            updatedAt: string;
          };

          return new Supplier({
            id: body.id,
            organizationId: body.organizationId,
            code: body.code,
            name: body.name,
            createdAt: new Date(body.createdAt),
            updatedAt: new Date(body.updatedAt),
          });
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

  /**
   * Creates a supplier record, translating the Prisma P2002 uniqueness error
   * on the supplier code into a domain SupplierCodeConflictError.
   */
  private async createSupplierRecord(tx: Prisma.TransactionClient, params: CreateSupplierParams) {
    try {
      return await tx.supplier.create({
        data: {
          organizationId: params.organizationId,
          code: params.code,
          name: params.name,
        },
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
  }
}
