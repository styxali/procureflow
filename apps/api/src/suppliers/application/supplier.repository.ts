// ==============================================================================
// Supplier Repository Port
// Domain-driven abstraction for Supplier persistence operations.
// ==============================================================================

import { type AuthenticatedPrincipal } from "../../auth/authenticated-principal.js";
import { type Supplier } from "../domain/supplier.entity.js";

export interface CreateSupplierParams {
  readonly organizationId: string;
  readonly code: string;
  readonly name: string;
  readonly idempotencyKey: string;
}

export interface UpdateSupplierParams {
  readonly supplierId: string;
  readonly organizationId: string;
  readonly code?: string;
  readonly name?: string;
  readonly expectedVersion: number;
  readonly idempotencyKey: string;
}

export interface UpdateSupplierResult {
  readonly supplier: Supplier;
  readonly created: boolean;
}

export interface ListSuppliersOptions {
  readonly organizationId: string;
  readonly limit: number;
  readonly cursor?: {
    readonly code: string;
  } | null;
}

export interface ListSuppliersResult {
  readonly items: Supplier[];
  readonly hasMore: boolean;
  readonly nextCursorCode: string | null;
}

export interface SupplierRepository {
  create(params: CreateSupplierParams, principal: AuthenticatedPrincipal): Promise<Supplier>;

  update(
    params: UpdateSupplierParams,
    principal: AuthenticatedPrincipal,
  ): Promise<UpdateSupplierResult>;

  list(
    options: ListSuppliersOptions,
    principal: AuthenticatedPrincipal,
  ): Promise<ListSuppliersResult>;
}

export const SUPPLIER_REPOSITORY = Symbol("SUPPLIER_REPOSITORY");
