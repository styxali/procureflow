import { Test, TestingModule } from "@nestjs/testing";
import { SuppliersModule } from "./suppliers.module.js";
import { CreateSupplierService } from "./application/create-supplier.service.js";
import { ListSuppliersService } from "./application/list-suppliers.service.js";
import { SUPPLIER_REPOSITORY } from "./application/supplier.repository.js";
import { PrismaSupplierRepository } from "./infrastructure/prisma-supplier.repository.js";
import { SuppliersController } from "./presentation/suppliers.controller.js";
import { TenantAccessService } from "../tenancy/tenant-access.service.js";
import { DATABASE_CLIENT } from "../database/database.tokens.js";
import { OIDC_CONFIGURATION } from "../auth/auth.tokens.js";

describe("SuppliersModule", () => {
  it("compiles and resolves all suppliers providers and controllers", async () => {
    const mockPrisma = {};
    const mockOidcConfig = {
      issuer: "https://auth.example.com",
      audience: "procureflow-api",
      jwksUrl: "https://auth.example.com/certs",
    };

    const moduleRef: TestingModule = await Test.createTestingModule({
      imports: [SuppliersModule],
    })
      .overrideProvider(DATABASE_CLIENT)
      .useValue(mockPrisma)
      .overrideProvider(OIDC_CONFIGURATION)
      .useValue(mockOidcConfig)
      .compile();

    expect(moduleRef.get(SuppliersController)).toBeDefined();
    expect(moduleRef.get(CreateSupplierService)).toBeDefined();
    expect(moduleRef.get(ListSuppliersService)).toBeDefined();
    expect(moduleRef.get(PrismaSupplierRepository)).toBeDefined();
    expect(moduleRef.get(SUPPLIER_REPOSITORY)).toBeInstanceOf(PrismaSupplierRepository);
    expect(moduleRef.get(TenantAccessService)).toBeDefined();
  });
});
