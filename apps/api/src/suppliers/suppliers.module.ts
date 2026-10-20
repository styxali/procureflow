// ==============================================================================
// SuppliersModule
// Configures supplier creation and listing capabilities within organizations.
// Wires the domain, application services, presentation controllers,
// Prisma repository implementing tenant-isolated persistence,
// and idempotency/audit infrastructure.
// ==============================================================================

import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { AuthorizationModule } from "../authorization/authorization.module.js";
import { TenancyModule } from "../tenancy/tenancy.module.js";
import { IdempotencyModule } from "../idempotency/idempotency.module.js";
import { AuditModule } from "../audit/audit.module.js";
import { CreateSupplierService } from "./application/create-supplier.service.js";
import { UpdateSupplierService } from "./application/update-supplier.service.js";
import { ListSuppliersService } from "./application/list-suppliers.service.js";
import { SUPPLIER_REPOSITORY } from "./application/supplier.repository.js";
import { PrismaSupplierRepository } from "./infrastructure/prisma-supplier.repository.js";
import { SuppliersController } from "./presentation/suppliers.controller.js";

@Module({
  imports: [AuthModule, TenancyModule, AuthorizationModule, IdempotencyModule, AuditModule],
  controllers: [SuppliersController],
  providers: [
    CreateSupplierService,
    UpdateSupplierService,
    ListSuppliersService,
    PrismaSupplierRepository,
    {
      provide: SUPPLIER_REPOSITORY,
      useClass: PrismaSupplierRepository,
    },
  ],
  exports: [
    CreateSupplierService,
    UpdateSupplierService,
    ListSuppliersService,
    SUPPLIER_REPOSITORY,
  ],
})
export class SuppliersModule {}
