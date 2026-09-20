// ==============================================================================
// ListSuppliersService
// Application service coordinating paginated supplier listing within an organization.
// ==============================================================================

import { Inject, Injectable } from "@nestjs/common";
import { type AuthenticatedPrincipal } from "../../auth/authenticated-principal.js";
import {
  SUPPLIER_REPOSITORY,
  type SupplierRepository,
  type ListSuppliersOptions,
  type ListSuppliersResult,
} from "./supplier.repository.js";

@Injectable()
export class ListSuppliersService {
  constructor(
    @Inject(SUPPLIER_REPOSITORY)
    private readonly supplierRepository: SupplierRepository,
  ) {}

  async execute(
    options: ListSuppliersOptions,
    principal: AuthenticatedPrincipal,
  ): Promise<ListSuppliersResult> {
    return this.supplierRepository.list(options, principal);
  }
}
