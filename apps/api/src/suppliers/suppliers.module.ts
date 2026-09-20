// ==============================================================================
// SuppliersModule
// Configures supplier creation and listing capabilities within organizations.
// Wires the domain, application services, presentation controllers, and
// Prisma repository implementing tenant-isolated persistence.
// ==============================================================================

import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { AuthorizationModule } from "../authorization/authorization.module.js";
import { TenancyModule } from "../tenancy/tenancy.module.js";
import { CreateSupplierService } from "./application/create-supplier.service.js";
import { ListSuppliersService } from "./application/list-suppliers.service.js";
import { SUPPLIER_REPOSITORY } from "./application/supplier.repository.js";
import { PrismaSupplierRepository } from "./infrastructure/prisma-supplier.repository.js";
import { SuppliersController } from "./presentation/suppliers.controller.js";

@Module({
  imports: [AuthModule, TenancyModule, AuthorizationModule],
  controllers: [SuppliersController],
  providers: [
    CreateSupplierService,
    ListSuppliersService,
    PrismaSupplierRepository,
    {
      provide: SUPPLIER_REPOSITORY,
      useClass: PrismaSupplierRepository,
    },
  ],
  exports: [CreateSupplierService, ListSuppliersService, SUPPLIER_REPOSITORY],
})
export class SuppliersModule {}
