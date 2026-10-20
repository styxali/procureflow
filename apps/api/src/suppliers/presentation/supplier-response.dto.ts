// ==============================================================================
// Supplier Response DTOs
// Explicit public response contracts for Supplier endpoints.
// Guarantees no raw Prisma or database internal representations leak.
// ==============================================================================

import { type Supplier } from "../domain/supplier.entity.js";

export interface SupplierResponse {
  readonly id: string;
  readonly organizationId: string;
  readonly code: string;
  readonly name: string;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface SupplierPageInfo {
  readonly nextCursor: string | null;
}

export interface ListSuppliersResponse {
  readonly items: readonly SupplierResponse[];
  readonly pageInfo: SupplierPageInfo;
}

/**
 * Maps a domain Supplier entity to an explicit public HTTP response object.
 */
export function toSupplierResponse(supplier: Supplier): SupplierResponse {
  return {
    id: supplier.id,
    organizationId: supplier.organizationId,
    code: supplier.code,
    name: supplier.name,
    version: supplier.version,
    createdAt: supplier.createdAt.toISOString(),
    updatedAt: supplier.updatedAt.toISOString(),
  };
}

/**
 * Maps an array of domain Supplier entities and a next cursor string to an
 * explicit paginated public HTTP response object.
 */
export function toListSuppliersResponse(
  items: readonly Supplier[],
  nextCursor: string | null,
): ListSuppliersResponse {
  return {
    items: items.map(toSupplierResponse),
    pageInfo: {
      nextCursor,
    },
  };
}
