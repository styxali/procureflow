import {
  ConflictException,
  ForbiddenException,
  HttpStatus,
  NotFoundException,
} from "@nestjs/common";
import { Test, TestingModule } from "@nestjs/testing";
import { OrganizationInvitationsController } from "./organization-invitations.controller.js";
import { CreateInvitationService } from "../application/create-invitation.service.js";
import { InvitationConflictError } from "../domain/invitation-conflict.error.js";
import { OrganizationAccessDeniedError } from "../domain/organization-access-denied.error.js";
import { OrganizationPermissionDeniedError } from "../../authorization/domain/organization-permission-denied.error.js";
import { OrganizationPermission } from "../../authorization/domain/organization-permission.js";
import { AuthenticatedPrincipal } from "../../auth/authenticated-principal.js";

describe("OrganizationInvitationsController", () => {
  let controller: OrganizationInvitationsController;
  let mockCreateService: { execute: jest.Mock };

  const orgId = "0191eb5a-3c22-7901-8fb5-03716d654321";
  const mockPrincipal = new AuthenticatedPrincipal({
    authIssuer: "https://auth.example.com",
    authSubject: "owner-123",
    email: "owner@example.test",
    emailVerified: true,
  });

  beforeEach(async () => {
    mockCreateService = { execute: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [OrganizationInvitationsController],
      providers: [{ provide: CreateInvitationService, useValue: mockCreateService }],
    }).compile();

    controller = module.get<OrganizationInvitationsController>(OrganizationInvitationsController);
  });

  it("successfully creates invitation and returns explicit public response shape", async () => {
    const expiresAt = new Date("2026-09-27T12:00:00.000Z");
    mockCreateService.execute.mockResolvedValue({
      id: "inv-1",
      organizationId: orgId,
      invitedEmail: "bob@example.test",
      role: "MEMBER",
      expiresAt,
      token: "A".repeat(43),
    });

    const response = await controller.create(orgId, { email: "bob@example.test" }, mockPrincipal);

    expect(response).toEqual({
      id: "inv-1",
      organizationId: orgId,
      invitedEmail: "bob@example.test",
      role: "MEMBER",
      expiresAt: expiresAt.toISOString(),
      token: "A".repeat(43),
    });
  });

  it("translates InvitationConflictError to HTTP 409 ConflictException", async () => {
    mockCreateService.execute.mockRejectedValue(new InvitationConflictError("bob@example.test"));

    await expect(
      controller.create(orgId, { email: "bob@example.test" }, mockPrincipal),
    ).rejects.toThrow(
      new ConflictException({
        statusCode: HttpStatus.CONFLICT,
        error: "Conflict",
        message: "Active invitation already exists for this email.",
      }),
    );
  });

  it("translates OrganizationPermissionDeniedError to HTTP 403 ForbiddenException", async () => {
    mockCreateService.execute.mockRejectedValue(
      new OrganizationPermissionDeniedError(
        orgId,
        mockPrincipal.authSubject,
        "MEMBER",
        OrganizationPermission.MembershipInvite,
      ),
    );

    await expect(
      controller.create(orgId, { email: "bob@example.test" }, mockPrincipal),
    ).rejects.toThrow(
      new ForbiddenException({
        statusCode: HttpStatus.FORBIDDEN,
        error: "Forbidden",
        message: "Insufficient organization permission.",
      }),
    );
  });

  it("translates OrganizationAccessDeniedError to HTTP 404 NotFoundException", async () => {
    mockCreateService.execute.mockRejectedValue(new OrganizationAccessDeniedError());

    await expect(
      controller.create(orgId, { email: "bob@example.test" }, mockPrincipal),
    ).rejects.toThrow(
      new NotFoundException({
        statusCode: HttpStatus.NOT_FOUND,
        error: "Not Found",
        message: "Organization not found.",
      }),
    );
  });

  it("rethrows unexpected errors", async () => {
    const error = new Error("Database unexpected failure");
    mockCreateService.execute.mockRejectedValue(error);

    await expect(
      controller.create(orgId, { email: "bob@example.test" }, mockPrincipal),
    ).rejects.toThrow(error);
  });
});
