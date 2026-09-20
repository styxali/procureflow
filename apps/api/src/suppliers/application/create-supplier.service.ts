// ==============================================================================
// CreateSupplierService
// Application service coordinating supplier creation within an organization.
// ==============================================================================

import { Inject, Injectable } from "@nestjs/common";
import { type AuthenticatedPrincipal } from "../../auth/authenticated-principal.js";
import { type Supplier } from "../domain/supplier.entity.js";
import {
  SUPPLIER_REPOSITORY,
  type SupplierRepository,
  type CreateSupplierParams,
} from "./supplier.repository.js";

@Injectable()
export class CreateSupplierService {
  constructor(
    @Inject(SUPPLIER_REPOSITORY)
    private readonly supplierRepository: SupplierRepository,
  ) {}

  async execute(
    params: CreateSupplierParams,
    principal: AuthenticatedPrincipal,
  ): Promise<Supplier> {
    return this.supplierRepository.create(params, principal);
  }
}
