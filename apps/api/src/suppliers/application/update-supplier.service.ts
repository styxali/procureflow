// ==============================================================================
// UpdateSupplierService
// Application service coordinating supplier updates with optimistic concurrency.
// ==============================================================================

import { Inject, Injectable } from "@nestjs/common";
import { type AuthenticatedPrincipal } from "../../auth/authenticated-principal.js";
import {
  SUPPLIER_REPOSITORY,
  type SupplierRepository,
  type UpdateSupplierParams,
  type UpdateSupplierResult,
} from "./supplier.repository.js";

@Injectable()
export class UpdateSupplierService {
  constructor(
    @Inject(SUPPLIER_REPOSITORY)
    private readonly supplierRepository: SupplierRepository,
  ) {}

  async execute(
    params: UpdateSupplierParams,
    principal: AuthenticatedPrincipal,
  ): Promise<UpdateSupplierResult> {
    // Validate idempotency key in service layer as well
    if (!params.idempotencyKey || params.idempotencyKey.trim().length === 0) {
      throw new Error("Idempotency key is required");
    }

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        params.idempotencyKey.trim(),
      )
    ) {
      throw new Error("Idempotency key must be a valid UUIDv4");
    }

    return this.supplierRepository.update(params, principal);
  }
}
