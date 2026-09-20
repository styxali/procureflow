// ==============================================================================
// AppModule
// Root application module composing DatabaseModule and HealthModule.
// ==============================================================================

import { Module } from "@nestjs/common";
import { DatabaseModule } from "./database/database.module.js";
import { HealthModule } from "./health/health.module.js";
import { OrganizationsModule } from "./organizations/organizations.module.js";

@Module({
  imports: [DatabaseModule, HealthModule, OrganizationsModule],
})
export class AppModule {}
