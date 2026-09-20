// ==============================================================================
// AppModule
// Root application module composing DatabaseModule and HealthModule.
// ==============================================================================

import { Module } from "@nestjs/common";
import { DatabaseModule } from "./database/database.module.js";
import { AuthModule } from "./auth/auth.module.js";
import { TenancyModule } from "./tenancy/tenancy.module.js";
import { HealthModule } from "./health/health.module.js";
import { OrganizationsModule } from "./organizations/organizations.module.js";
import { SuppliersModule } from "./suppliers/suppliers.module.js";

@Module({
  imports: [
    DatabaseModule,
    AuthModule,
    TenancyModule,
    HealthModule,
    OrganizationsModule,
    SuppliersModule,
  ],
})
export class AppModule {}
