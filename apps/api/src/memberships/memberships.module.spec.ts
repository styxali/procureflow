import { Test, TestingModule } from "@nestjs/testing";
import { MembershipsModule } from "./memberships.module.js";
import { CreateInvitationService } from "./application/create-invitation.service.js";
import { AcceptInvitationService } from "./application/accept-invitation.service.js";
import { INVITATION_REPOSITORY } from "./application/invitation.repository.js";
import { PrismaInvitationRepository } from "./infrastructure/prisma-invitation.repository.js";
import { OrganizationInvitationsController } from "./presentation/organization-invitations.controller.js";
import { AcceptInvitationsController } from "./presentation/accept-invitations.controller.js";
import { DATABASE_CLIENT } from "../database/database.tokens.js";
import { OIDC_CONFIGURATION } from "../auth/auth.tokens.js";

describe("MembershipsModule", () => {
  it("compiles and resolves all memberships providers and controllers", async () => {
    const mockPrisma = {};
    const mockOidcConfig = {
      issuer: "https://auth.example.com",
      audience: "procureflow-api",
      jwksUrl: "https://auth.example.com/certs",
    };

    const moduleRef: TestingModule = await Test.createTestingModule({
      imports: [MembershipsModule],
    })
      .overrideProvider(DATABASE_CLIENT)
      .useValue(mockPrisma)
      .overrideProvider(OIDC_CONFIGURATION)
      .useValue(mockOidcConfig)
      .compile();

    expect(moduleRef.get(OrganizationInvitationsController)).toBeDefined();
    expect(moduleRef.get(AcceptInvitationsController)).toBeDefined();
    expect(moduleRef.get(CreateInvitationService)).toBeDefined();
    expect(moduleRef.get(AcceptInvitationService)).toBeDefined();
    expect(moduleRef.get(PrismaInvitationRepository)).toBeDefined();
    expect(moduleRef.get(INVITATION_REPOSITORY)).toBeInstanceOf(PrismaInvitationRepository);
  });
});
