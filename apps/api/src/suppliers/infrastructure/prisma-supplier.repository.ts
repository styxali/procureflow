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
  computeUpdateRequestFingerprint,
  computeKeyHash,
} from "../../idempotency/application/request-fingerprint.js";
import { Supplier } from "../domain/supplier.entity.js";
import { SupplierCodeConflictError } from "../domain/supplier-code-conflict.error.js";
import { ConcurrencyConflictError } from "../domain/concurrency-conflict.error.js";
import { OrganizationAccessDeniedError } from "../domain/organization-access-denied.error.js";
import {
  type SupplierRepository,
  type CreateSupplierParams,
  type UpdateSupplierParams,
  type UpdateSupplierResult,
  type ListSuppliersOptions,
  type ListSuppliersResult,
} from "../application/supplier.repository.js";

interface P2002ErrorMeta {
  readonly target?: string[] | string;
  readonly constraint?: string;
  readonly driverAdapterError?: {
    readonly cause?: {
      readonly constraint?: {
        readonly index?: string;
      };
    };
  };
}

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
                version: record.version,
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
                  version: supplier.version,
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
            version: number;
            createdAt: string;
            updatedAt: string;
          };

          return new Supplier({
            id: body.id,
            organizationId: body.organizationId,
            code: body.code,
            name: body.name,
            version: body.version,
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

  async update(
    params: UpdateSupplierParams,
    principal: AuthenticatedPrincipal,
  ): Promise<UpdateSupplierResult> {
    try {
      return await this.authorizationService.run(
        principal,
        params.organizationId,
        OrganizationPermission.SupplierUpdate,
        async ({ transaction: tx, user }) => {
          const keyHash = computeKeyHash(params.idempotencyKey);
          const requestFingerprint = computeUpdateRequestFingerprint({
            operation: "supplier.update.v1",
            organizationId: params.organizationId,
            supplierId: params.supplierId,
            expectedVersion: params.expectedVersion,
            patch: {
              hasCode: params.code !== undefined,
              code: params.code,
              hasName: params.name !== undefined,
              name: params.name,
            },
          } as {
            readonly operation: string;
            readonly organizationId: string;
            readonly supplierId: string;
            readonly expectedVersion: number;
            readonly patch: {
              readonly hasCode: boolean;
              readonly code?: string;
              readonly hasName: boolean;
              readonly name?: string;
            };
          });

          const outcome = await this.idempotencyService.execute(
            tx,
            {
              organizationId: params.organizationId,
              actorUserId: user.id,
              operation: "supplier.update.v1",
              idempotencyKey: params.idempotencyKey,
              keyHash,
              requestFingerprint,
            },
            async (idempotencyRecordId: string) => {
              // Build the update data from the optional fields.
              const data: Record<string, unknown> = {};
              if (params.code !== undefined) {
                data.code = params.code;
              }
              if (params.name !== undefined) {
                data.name = params.name;
              }

              // Atomic update with version compare-and-swap.
              try {
                const record = await tx.supplier.update({
                  where: {
                    id: params.supplierId,
                    organizationId: params.organizationId,
                    version: params.expectedVersion,
                  },
                  data: {
                    ...data,
                    version: { increment: 1 },
                  },
                });

                const supplier = new Supplier({
                  id: record.id,
                  organizationId: record.organizationId,
                  code: record.code,
                  name: record.name,
                  version: record.version,
                  createdAt: record.createdAt,
                  updatedAt: record.updatedAt,
                });

                // Audit within the same transaction.
                await this.auditService.record(tx, {
                  organizationId: params.organizationId,
                  actorUserId: user.id,
                  action: "supplier.updated",
                  resourceType: "supplier",
                  resourceId: supplier.id,
                  metadata: {
                    changedFields: Object.keys(data).sort(),
                    fromVersion: params.expectedVersion,
                    toVersion: supplier.version,
                  },
                  idempotencyRecordId,
                });

                return {
                  statusCode: 200,
                  body: {
                    id: supplier.id,
                    organizationId: supplier.organizationId,
                    code: supplier.code,
                    name: supplier.name,
                    version: supplier.version,
                    createdAt: supplier.createdAt.toISOString(),
                    updatedAt: supplier.updatedAt.toISOString(),
                  },
                };
              } catch (error: unknown) {
                if (
                  error instanceof Prisma.PrismaClientKnownRequestError &&
                  error.code === "P2002"
                ) {
                  const meta = (error.meta ?? {}) as P2002ErrorMeta;
                  const target = Array.isArray(meta.target)
                    ? meta.target
                    : typeof meta.target === "string"
                      ? [meta.target]
                      : undefined;
                  const constraint =
                    meta.constraint ?? meta.driverAdapterError?.cause?.constraint?.index;
                  if (
                    (target && target[0] === "organizationId" && target[1] === "code") ||
                    constraint === "suppliers_organization_code_key" ||
                    constraint === "suppliers_organization_id_code_key" ||
                    (Array.isArray(target) && target.includes("code"))
                  ) {
                    throw new SupplierCodeConflictError(params.code ?? "unknown");
                  }
                }
                if (
                  error instanceof Prisma.PrismaClientKnownRequestError &&
                  error.code === "P2025"
                ) {
                  // P2025: Record to update not found.
                  // Differentiate: does the supplier exist at all (version mismatch)?
                  const existing = await tx.supplier.findUnique({
                    where: {
                      id: params.supplierId,
                      organizationId: params.organizationId,
                    },
                    select: { id: true, version: true },
                  });

                  if (existing) {
                    // Supplier exists but version mismatch → concurrency conflict.
                    throw new ConcurrencyConflictError(params.supplierId, params.expectedVersion);
                  }
                  // Supplier doesn't exist at all. Let the error propagate
                  // naturally for the authorization layer to handle or return 404.
                }
                throw error;
              }
            },
          );

          // Reconstruct Supplier entity from outcome body (works for both new and replay).
          const body = outcome.body as {
            id: string;
            organizationId: string;
            code: string;
            name: string;
            version: number;
            createdAt: string;
            updatedAt: string;
          };

          return {
            supplier: new Supplier({
              id: body.id,
              organizationId: body.organizationId,
              code: body.code,
              name: body.name,
              version: body.version,
              createdAt: new Date(body.createdAt),
              updatedAt: new Date(body.updatedAt),
            }),
            created: !outcome.replay,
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
                version: record.version,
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
