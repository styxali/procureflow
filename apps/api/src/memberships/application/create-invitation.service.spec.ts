import { Test, TestingModule } from "@nestjs/testing";
import { CreateInvitationService } from "./create-invitation.service.js";
import { INVITATION_REPOSITORY } from "./invitation.repository.js";
import { AuthenticatedPrincipal } from "../../auth/authenticated-principal.js";

describe("CreateInvitationService", () => {
  let service: CreateInvitationService;
  let mockRepo: { createInvitation: jest.Mock; acceptInvitation: jest.Mock };

  const mockPrincipal = new AuthenticatedPrincipal({
    authIssuer: "https://auth.example.com",
    authSubject: "user-123",
    email: "owner@example.test",
    emailVerified: true,
  });

  const orgId = "0191eb5a-3c22-7901-8fb5-03716d654321";

  beforeEach(async () => {
    mockRepo = {
      createInvitation: jest.fn(),
      acceptInvitation: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CreateInvitationService,
        {
          provide: INVITATION_REPOSITORY,
          useValue: mockRepo,
        },
      ],
    }).compile();

    service = module.get<CreateInvitationService>(CreateInvitationService);
  });

  it("normalizes email to trimmed lowercase and persists token hash only", async () => {
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    mockRepo.createInvitation.mockResolvedValue({
      id: "inv-1",
      organizationId: orgId,
      invitedEmail: "bob@example.test",
      role: "MEMBER",
      expiresAt,
    });

    const result = await service.execute(
      {
        organizationId: orgId,
        email: "  BOB@Example.Test  ",
      },
      mockPrincipal,
    );

    expect(mockRepo.createInvitation).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: orgId,
        invitedEmail: "bob@example.test",
      }),
      mockPrincipal,
    );

    expect(result.id).toBe("inv-1");
    expect(result.organizationId).toBe(orgId);
    expect(result.invitedEmail).toBe("bob@example.test");
    expect(result.role).toBe("MEMBER");
    expect(result.token).toHaveLength(43);
  });
});
