// ==============================================================================
// TenancyModule
// Module exposing TenantAccessService for tenant-scoped operations.
// ==============================================================================

import { Module } from "@nestjs/common";
import { DatabaseModule } from "../database/database.module.js";
import { TenantAccessService } from "./tenant-access.service.js";

@Module({
  imports: [DatabaseModule],
  providers: [TenantAccessService],
  exports: [TenantAccessService],
})
export class TenancyModule {}
