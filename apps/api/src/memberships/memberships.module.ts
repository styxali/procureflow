// ==============================================================================
// MembershipsModule
// Configures organization invitation creation and acceptance capabilities.
// Wires domain entities, application services, presentation controllers,
// and Prisma repository implementing invitation lifecycles.
// ==============================================================================

import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { DatabaseModule } from "../database/database.module.js";
import { AuthorizationModule } from "../authorization/authorization.module.js";
import { CreateInvitationService } from "./application/create-invitation.service.js";
import { AcceptInvitationService } from "./application/accept-invitation.service.js";
import { INVITATION_REPOSITORY } from "./application/invitation.repository.js";
import { PrismaInvitationRepository } from "./infrastructure/prisma-invitation.repository.js";
import { OrganizationInvitationsController } from "./presentation/organization-invitations.controller.js";
import { AcceptInvitationsController } from "./presentation/accept-invitations.controller.js";

@Module({
  imports: [AuthModule, DatabaseModule, AuthorizationModule],
  controllers: [OrganizationInvitationsController, AcceptInvitationsController],
  providers: [
    CreateInvitationService,
    AcceptInvitationService,
    PrismaInvitationRepository,
    {
      provide: INVITATION_REPOSITORY,
      useClass: PrismaInvitationRepository,
    },
  ],
  exports: [CreateInvitationService, AcceptInvitationService, INVITATION_REPOSITORY],
})
export class MembershipsModule {}
