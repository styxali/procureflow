// ==============================================================================
// AppModule
// Root application module composing all feature and infrastructure modules.
// ==============================================================================

import { Module } from "@nestjs/common";
import { DatabaseModule } from "./database/database.module.js";
import { AuthModule } from "./auth/auth.module.js";
import { TenancyModule } from "./tenancy/tenancy.module.js";
import { HealthModule } from "./health/health.module.js";
import { OrganizationsModule } from "./organizations/organizations.module.js";
import { SuppliersModule } from "./suppliers/suppliers.module.js";
import { AuthorizationModule } from "./authorization/authorization.module.js";
import { MembershipsModule } from "./memberships/memberships.module.js";
import { IdempotencyModule } from "./idempotency/idempotency.module.js";
import { AuditModule } from "./audit/audit.module.js";

@Module({
  imports: [
    DatabaseModule,
    AuthModule,
    TenancyModule,
    HealthModule,
    OrganizationsModule,
    SuppliersModule,
    AuthorizationModule,
    MembershipsModule,
    IdempotencyModule,
    AuditModule,
  ],
})
export class AppModule {}
