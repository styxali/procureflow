import { Test, TestingModule } from "@nestjs/testing";
import { AcceptInvitationService } from "./accept-invitation.service.js";
import { INVITATION_REPOSITORY } from "./invitation.repository.js";
import { AuthenticatedPrincipal } from "../../auth/authenticated-principal.js";
import { InvitationNotFoundError } from "../domain/invitation-not-found.error.js";
import { hashInvitationToken } from "../domain/invitation-token.js";

describe("AcceptInvitationService", () => {
  let service: AcceptInvitationService;
  let mockRepo: { createInvitation: jest.Mock; acceptInvitation: jest.Mock };

  const validToken = "A".repeat(43);
  const orgId = "0191eb5a-3c22-7901-8fb5-03716d654321";

  beforeEach(async () => {
    mockRepo = {
      createInvitation: jest.fn(),
      acceptInvitation: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AcceptInvitationService,
        {
          provide: INVITATION_REPOSITORY,
          useValue: mockRepo,
        },
      ],
    }).compile();

    service = module.get<AcceptInvitationService>(AcceptInvitationService);
  });

  it("throws InvitationNotFoundError before DB if principal has no email", async () => {
    const noEmailPrincipal = new AuthenticatedPrincipal({
      authIssuer: "https://auth.example.com",
      authSubject: "user-123",
      emailVerified: true,
    });

    await expect(service.execute({ token: validToken }, noEmailPrincipal)).rejects.toThrow(
      InvitationNotFoundError,
    );
    expect(mockRepo.acceptInvitation).not.toHaveBeenCalled();
  });

  it("throws InvitationNotFoundError before DB if principal email is not verified", async () => {
    const unverifiedPrincipal = new AuthenticatedPrincipal({
      authIssuer: "https://auth.example.com",
      authSubject: "user-123",
      email: "bob@example.test",
      emailVerified: false,
    });

    await expect(service.execute({ token: validToken }, unverifiedPrincipal)).rejects.toThrow(
      InvitationNotFoundError,
    );
    expect(mockRepo.acceptInvitation).not.toHaveBeenCalled();
  });

  it("hashes token and delegates to repository when email is verified", async () => {
    const verifiedPrincipal = new AuthenticatedPrincipal({
      authIssuer: "https://auth.example.com",
      authSubject: "user-123",
      email: "bob@example.test",
      emailVerified: true,
    });

    const now = new Date();
    mockRepo.acceptInvitation.mockResolvedValue({
      organizationId: orgId,
      userId: "user-123",
      role: "MEMBER",
      createdAt: now,
    });

    const result = await service.execute({ token: validToken }, verifiedPrincipal);

    const expectedHash = hashInvitationToken(validToken);
    expect(mockRepo.acceptInvitation).toHaveBeenCalledWith(expectedHash, verifiedPrincipal);
    expect(result.organizationId).toBe(orgId);
    expect(result.userId).toBe("user-123");
    expect(result.role).toBe("MEMBER");
    expect(result.createdAt).toBe(now);
  });
});
