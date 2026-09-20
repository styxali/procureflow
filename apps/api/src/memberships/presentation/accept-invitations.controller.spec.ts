import { HttpStatus, NotFoundException } from "@nestjs/common";
import { Test, TestingModule } from "@nestjs/testing";
import { AcceptInvitationsController } from "./accept-invitations.controller.js";
import { AcceptInvitationService } from "../application/accept-invitation.service.js";
import { InvitationNotFoundError } from "../domain/invitation-not-found.error.js";
import { AuthenticatedPrincipal } from "../../auth/authenticated-principal.js";

describe("AcceptInvitationsController", () => {
  let controller: AcceptInvitationsController;
  let mockAcceptService: { execute: jest.Mock };

  const validToken = "A".repeat(43);
  const orgId = "0191eb5a-3c22-7901-8fb5-03716d654321";
  const userId = "0191eb5a-3c22-7901-8fb5-03716d111111";

  const mockPrincipal = new AuthenticatedPrincipal({
    authIssuer: "https://auth.example.com",
    authSubject: "invitee-456",
    email: "bob@example.test",
    emailVerified: true,
  });

  beforeEach(async () => {
    mockAcceptService = { execute: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AcceptInvitationsController],
      providers: [{ provide: AcceptInvitationService, useValue: mockAcceptService }],
    }).compile();

    controller = module.get<AcceptInvitationsController>(AcceptInvitationsController);
  });

  it("successfully accepts invitation and returns explicit membership response", async () => {
    const now = new Date("2026-09-20T12:00:00.000Z");
    mockAcceptService.execute.mockResolvedValue({
      organizationId: orgId,
      userId,
      role: "MEMBER",
      createdAt: now,
    });

    const response = await controller.accept({ token: validToken }, mockPrincipal);

    expect(response).toEqual({
      organizationId: orgId,
      userId,
      role: "MEMBER",
      createdAt: now.toISOString(),
    });
  });

  it("translates InvitationNotFoundError to HTTP 404 NotFoundException", async () => {
    mockAcceptService.execute.mockRejectedValue(new InvitationNotFoundError());

    await expect(controller.accept({ token: validToken }, mockPrincipal)).rejects.toThrow(
      new NotFoundException({
        statusCode: HttpStatus.NOT_FOUND,
        error: "Not Found",
        message: "Organization invitation not found.",
      }),
    );
  });

  it("rethrows unexpected errors", async () => {
    const error = new Error("Database network failure");
    mockAcceptService.execute.mockRejectedValue(error);

    await expect(controller.accept({ token: validToken }, mockPrincipal)).rejects.toThrow(error);
  });
});
