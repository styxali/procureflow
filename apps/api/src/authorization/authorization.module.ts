// ==============================================================================
// AuthorizationModule
// Configures and exports OrganizationAuthorizationService for tenant permission enforcement.
// ==============================================================================

import { Module } from "@nestjs/common";
import { TenancyModule } from "../tenancy/tenancy.module.js";
import { OrganizationAuthorizationService } from "./application/organization-authorization.service.js";

@Module({
  imports: [TenancyModule],
  providers: [OrganizationAuthorizationService],
  exports: [OrganizationAuthorizationService],
})
export class AuthorizationModule {}
