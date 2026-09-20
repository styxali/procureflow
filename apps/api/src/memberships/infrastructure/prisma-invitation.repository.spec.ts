import { Test, TestingModule } from "@nestjs/testing";
import { Prisma, OrganizationMembershipRequiredError } from "@procureflow/database";
import { PrismaInvitationRepository } from "./prisma-invitation.repository.js";
import { DATABASE_CLIENT } from "../../database/database.tokens.js";
import { OrganizationAuthorizationService } from "../../authorization/application/organization-authorization.service.js";
import { OrganizationPermission } from "../../authorization/domain/organization-permission.js";
import { AuthenticatedPrincipal } from "../../auth/authenticated-principal.js";
import { InvitationConflictError } from "../domain/invitation-conflict.error.js";
import { InvitationNotFoundError } from "../domain/invitation-not-found.error.js";
import { OrganizationAccessDeniedError } from "../domain/organization-access-denied.error.js";

// Mock runInAuthenticatedTransaction and setTransactionLocalInvitationId from @procureflow/database
jest.mock("@procureflow/database", () => {
  const actual = jest.requireActual<Record<string, unknown>>("@procureflow/database");
  return {
    ...actual,
    runInAuthenticatedTransaction: jest.fn(),
    setTransactionLocalInvitationId: jest.fn(),
  };
});

import {
  runInAuthenticatedTransaction,
  setTransactionLocalInvitationId,
} from "@procureflow/database";

describe("PrismaInvitationRepository", () => {
  let repository: PrismaInvitationRepository;
  let mockClient: { $transaction: jest.Mock };
  let mockAuthorizationService: { run: jest.Mock };

  const orgId = "0191eb5a-3c22-7901-8fb5-03716d654321";
  const userId = "0191eb5a-3c22-7901-8fb5-03716d111111";

  const ownerPrincipal = new AuthenticatedPrincipal({
    authIssuer: "https://auth.example.com",
    authSubject: "owner-123",
    email: "owner@example.test",
    emailVerified: true,
  });

  const inviteePrincipal = new AuthenticatedPrincipal({
    authIssuer: "https://auth.example.com",
    authSubject: "invitee-456",
    email: "bob@example.test",
    emailVerified: true,
  });

  beforeEach(async () => {
    mockClient = { $transaction: jest.fn() };
    mockAuthorizationService = { run: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PrismaInvitationRepository,
        { provide: DATABASE_CLIENT, useValue: mockClient },
        { provide: OrganizationAuthorizationService, useValue: mockAuthorizationService },
      ],
    }).compile();

    repository = module.get<PrismaInvitationRepository>(PrismaInvitationRepository);
  });

  describe("createInvitation", () => {
    it("executes inside authorization transaction, revokes expired invites, and inserts MEMBER invitation", async () => {
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
      const mockTx = {
        $executeRaw: jest.fn().mockResolvedValue(1),
        organizationInvitation: {
          create: jest.fn().mockResolvedValue({
            id: "inv-1",
            organizationId: orgId,
            invitedEmail: "bob@example.test",
            role: "MEMBER",
            tokenHash: "a".repeat(64),
            createdByUserId: userId,
            expiresAt,
          }),
        },
      };

      mockAuthorizationService.run.mockImplementation(
        (
          _principal: unknown,
          _orgId: unknown,
          _perm: unknown,
          operation: (ctx: { transaction: unknown; user: { id: string } }) => Promise<unknown>,
        ) => operation({ transaction: mockTx, user: { id: userId } }),
      );

      const result = await repository.createInvitation(
        {
          organizationId: orgId,
          invitedEmail: "bob@example.test",
          tokenHash: "a".repeat(64),
          expiresAt,
        },
        ownerPrincipal,
      );

      expect(mockAuthorizationService.run).toHaveBeenCalledWith(
        ownerPrincipal,
        orgId,
        OrganizationPermission.MembershipInvite,
        expect.any(Function),
      );
      expect(mockTx.$executeRaw).toHaveBeenCalled();
      expect(mockTx.organizationInvitation.create).toHaveBeenCalledWith({
        data: {
          organizationId: orgId,
          invitedEmail: "bob@example.test",
          role: "MEMBER",
          tokenHash: "a".repeat(64),
          createdByUserId: userId,
          expiresAt,
        },
      });
      expect(result.id).toBe("inv-1");
      expect(result.invitedEmail).toBe("bob@example.test");
      expect(result.role).toBe("MEMBER");
    });

    it("translates P2002 error with active_email_key constraint to InvitationConflictError", async () => {
      const p2002Error = new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "7.10.0",
        meta: {
          driverAdapterError: {
            cause: {
              constraint: {
                index: "organization_invitations_active_email_key",
              },
            },
          },
        },
      });

      const mockTx = {
        $executeRaw: jest.fn().mockResolvedValue(0),
        organizationInvitation: {
          create: jest.fn().mockRejectedValue(p2002Error),
        },
      };

      mockAuthorizationService.run.mockImplementation(
        (
          _principal: unknown,
          _orgId: unknown,
          _perm: unknown,
          operation: (ctx: { transaction: unknown; user: { id: string } }) => Promise<unknown>,
        ) => operation({ transaction: mockTx, user: { id: userId } }),
      );

      await expect(
        repository.createInvitation(
          {
            organizationId: orgId,
            invitedEmail: "bob@example.test",
            tokenHash: "a".repeat(64),
            expiresAt: new Date(),
          },
          ownerPrincipal,
        ),
      ).rejects.toThrow(InvitationConflictError);
    });

    it("translates P2002 error with target containing invitedEmail to InvitationConflictError", async () => {
      const p2002Error = new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "7.10.0",
        meta: {
          target: ["organization_id", "invited_email"],
        },
      });

      const mockTx = {
        $executeRaw: jest.fn().mockResolvedValue(0),
        organizationInvitation: {
          create: jest.fn().mockRejectedValue(p2002Error),
        },
      };

      mockAuthorizationService.run.mockImplementation(
        (
          _principal: unknown,
          _orgId: unknown,
          _perm: unknown,
          operation: (ctx: { transaction: unknown; user: { id: string } }) => Promise<unknown>,
        ) => operation({ transaction: mockTx, user: { id: userId } }),
      );

      await expect(
        repository.createInvitation(
          {
            organizationId: orgId,
            invitedEmail: "bob@example.test",
            tokenHash: "a".repeat(64),
            expiresAt: new Date(),
          },
          ownerPrincipal,
        ),
      ).rejects.toThrow(InvitationConflictError);
    });

    it("rethrows unrelated P2002 error", async () => {
      const p2002Error = new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "7.10.0",
        meta: { target: ["unrelated_column"] },
      });

      const mockTx = {
        $executeRaw: jest.fn().mockResolvedValue(0),
        organizationInvitation: {
          create: jest.fn().mockRejectedValue(p2002Error),
        },
      };

      mockAuthorizationService.run.mockImplementation(
        (
          _principal: unknown,
          _orgId: unknown,
          _perm: unknown,
          operation: (ctx: { transaction: unknown; user: { id: string } }) => Promise<unknown>,
        ) => operation({ transaction: mockTx, user: { id: userId } }),
      );

      await expect(
        repository.createInvitation(
          {
            organizationId: orgId,
            invitedEmail: "bob@example.test",
            tokenHash: "a".repeat(64),
            expiresAt: new Date(),
          },
          ownerPrincipal,
        ),
      ).rejects.toThrow(p2002Error);
    });

    it("translates OrganizationMembershipRequiredError to OrganizationAccessDeniedError", async () => {
      mockAuthorizationService.run.mockRejectedValue(
        new OrganizationMembershipRequiredError(orgId, userId),
      );

      await expect(
        repository.createInvitation(
          {
            organizationId: orgId,
            invitedEmail: "bob@example.test",
            tokenHash: "a".repeat(64),
            expiresAt: new Date(),
          },
          ownerPrincipal,
        ),
      ).rejects.toThrow(OrganizationAccessDeniedError);
    });
  });

  describe("acceptInvitation", () => {
    it("locks row FOR UPDATE, sets invitation id context, creates membership, and updates invitation", async () => {
      const futureExpiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      const mockRow = {
        id: "inv-1",
        organization_id: orgId,
        invited_email: "bob@example.test",
        role: "MEMBER",
        expires_at: futureExpiry,
        accepted_at: null,
        revoked_at: null,
      };

      const now = new Date();
      const mockTx = {
        $queryRaw: jest.fn().mockResolvedValue([mockRow]),
        organizationMembership: {
          create: jest.fn().mockResolvedValue({
            organizationId: orgId,
            userId,
            role: "MEMBER",
            createdAt: now,
          }),
        },
        organizationInvitation: {
          update: jest.fn().mockResolvedValue({}),
        },
      };

      (runInAuthenticatedTransaction as jest.Mock).mockImplementation(
        (
          _client: unknown,
          _identity: unknown,
          operation: (tx: unknown, user: { id: string }) => Promise<unknown>,
        ) => operation(mockTx, { id: userId }),
      );

      const result = await repository.acceptInvitation("b".repeat(64), inviteePrincipal);

      expect(runInAuthenticatedTransaction).toHaveBeenCalled();
      expect(mockTx.$queryRaw).toHaveBeenCalled();
      expect(setTransactionLocalInvitationId).toHaveBeenCalledWith(mockTx, "inv-1");
      expect(mockTx.organizationMembership.create).toHaveBeenCalledWith({
        data: {
          organizationId: orgId,
          userId,
          role: "MEMBER",
        },
      });
      expect(mockTx.organizationInvitation.update).toHaveBeenCalled();
      const updateCall = mockTx.organizationInvitation.update.mock.calls[0] as [
        { where: { id: string }; data: { acceptedByUserId: string } },
      ];
      expect(updateCall[0].where.id).toBe("inv-1");
      expect(updateCall[0].data.acceptedByUserId).toBe(userId);
      expect(result.organizationId).toBe(orgId);
      expect(result.userId).toBe(userId);
      expect(result.role).toBe("MEMBER");
    });

    it("throws InvitationNotFoundError when queryRaw returns no rows", async () => {
      const mockTx = {
        $queryRaw: jest.fn().mockResolvedValue([]),
      };

      (runInAuthenticatedTransaction as jest.Mock).mockImplementation(
        (
          _client: unknown,
          _identity: unknown,
          operation: (tx: unknown, user: { id: string }) => Promise<unknown>,
        ) => operation(mockTx, { id: userId }),
      );

      await expect(repository.acceptInvitation("b".repeat(64), inviteePrincipal)).rejects.toThrow(
        InvitationNotFoundError,
      );
    });

    it("throws InvitationNotFoundError when invitation is expired", async () => {
      const pastExpiry = new Date(Date.now() - 1000);
      const mockRow = {
        id: "inv-1",
        organization_id: orgId,
        invited_email: "bob@example.test",
        role: "MEMBER",
        expires_at: pastExpiry,
        accepted_at: null,
        revoked_at: null,
      };

      const mockTx = {
        $queryRaw: jest.fn().mockResolvedValue([mockRow]),
      };

      (runInAuthenticatedTransaction as jest.Mock).mockImplementation(
        (
          _client: unknown,
          _identity: unknown,
          operation: (tx: unknown, user: { id: string }) => Promise<unknown>,
        ) => operation(mockTx, { id: userId }),
      );

      await expect(repository.acceptInvitation("b".repeat(64), inviteePrincipal)).rejects.toThrow(
        InvitationNotFoundError,
      );
    });

    it("throws InvitationNotFoundError when invitation is already accepted", async () => {
      const mockRow = {
        id: "inv-1",
        organization_id: orgId,
        invited_email: "bob@example.test",
        role: "MEMBER",
        expires_at: new Date(Date.now() + 10000),
        accepted_at: new Date(),
        revoked_at: null,
      };

      const mockTx = {
        $queryRaw: jest.fn().mockResolvedValue([mockRow]),
      };

      (runInAuthenticatedTransaction as jest.Mock).mockImplementation(
        (
          _client: unknown,
          _identity: unknown,
          operation: (tx: unknown, user: { id: string }) => Promise<unknown>,
        ) => operation(mockTx, { id: userId }),
      );

      await expect(repository.acceptInvitation("b".repeat(64), inviteePrincipal)).rejects.toThrow(
        InvitationNotFoundError,
      );
    });

    it("throws InvitationNotFoundError when invitation is revoked", async () => {
      const mockRow = {
        id: "inv-1",
        organization_id: orgId,
        invited_email: "bob@example.test",
        role: "MEMBER",
        expires_at: new Date(Date.now() + 10000),
        accepted_at: null,
        revoked_at: new Date(),
      };

      const mockTx = {
        $queryRaw: jest.fn().mockResolvedValue([mockRow]),
      };

      (runInAuthenticatedTransaction as jest.Mock).mockImplementation(
        (
          _client: unknown,
          _identity: unknown,
          operation: (tx: unknown, user: { id: string }) => Promise<unknown>,
        ) => operation(mockTx, { id: userId }),
      );

      await expect(repository.acceptInvitation("b".repeat(64), inviteePrincipal)).rejects.toThrow(
        InvitationNotFoundError,
      );
    });

    it("throws InvitationNotFoundError when principal email does not match invited email", async () => {
      const mockRow = {
        id: "inv-1",
        organization_id: orgId,
        invited_email: "charlie@example.test",
        role: "MEMBER",
        expires_at: new Date(Date.now() + 10000),
        accepted_at: null,
        revoked_at: null,
      };

      const mockTx = {
        $queryRaw: jest.fn().mockResolvedValue([mockRow]),
      };

      (runInAuthenticatedTransaction as jest.Mock).mockImplementation(
        (
          _client: unknown,
          _identity: unknown,
          operation: (tx: unknown, user: { id: string }) => Promise<unknown>,
        ) => operation(mockTx, { id: userId }),
      );

      await expect(
        repository.acceptInvitation("b".repeat(64), inviteePrincipal), // inviteePrincipal email is bob@example.test
      ).rejects.toThrow(InvitationNotFoundError);
    });
  });
});
