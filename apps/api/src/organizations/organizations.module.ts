// ==============================================================================
// OrganizationsModule
// Wires the organizations vertical slice domain, application, infrastructure,
// and presentation layers into the NestJS dependency injection context.
// ==============================================================================

import { Module } from "@nestjs/common";
import { DatabaseModule } from "../database/database.module.js";
import { AuthModule } from "../auth/auth.module.js";
import { CreateOrganizationService } from "./application/create-organization.service.js";
import {
  ORGANIZATION_REPOSITORY,
  type OrganizationRepository,
} from "./application/organization.repository.js";
import { PrismaOrganizationRepository } from "./infrastructure/prisma-organization.repository.js";
import { OrganizationsController } from "./presentation/organizations.controller.js";

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [OrganizationsController],
  providers: [
    {
      provide: ORGANIZATION_REPOSITORY,
      useClass: PrismaOrganizationRepository,
    },
    {
      provide: CreateOrganizationService,
      useFactory: (repo: OrganizationRepository) => new CreateOrganizationService(repo),
      inject: [ORGANIZATION_REPOSITORY],
    },
  ],
  exports: [ORGANIZATION_REPOSITORY, CreateOrganizationService],
})
export class OrganizationsModule {}
