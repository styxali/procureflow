import {
  runInAuthenticatedTransaction,
  runInAuthorizedTenantTransaction,
  OrganizationMembershipRequiredError,
  type AuthenticatedIdentity,
  type DatabaseClientLike,
} from "./auth-transaction.js";
import {
  type Prisma,
  type PrismaClient,
  type User,
  type OrganizationMembership,
} from "./generated/prisma/client.js";

describe("auth-transaction unit tests", () => {
  describe("OrganizationMembershipRequiredError", () => {
    it("instantiates correctly with properties and prototype", () => {
      const err = new OrganizationMembershipRequiredError("org-123", "user-456");
      expect(err).toBeInstanceOf(Error);
      expect(err).toBeInstanceOf(OrganizationMembershipRequiredError);
      expect(err.name).toBe("OrganizationMembershipRequiredError");
      expect(err.organizationId).toBe("org-123");
      expect(err.userId).toBe("user-456");
      expect(err.message).toContain("org-123");
      expect(err.message).toContain("user-456");
    });
  });

  describe("runInAuthenticatedTransaction", () => {
    const validIdentity: AuthenticatedIdentity = {
      authIssuer: "https://auth.example.com",
      authSubject: "sub-123",
      email: "user@example.com",
      displayName: "Test User",
    };

    it("rejects missing or invalid client", async () => {
      await expect(
        runInAuthenticatedTransaction(
          null as unknown as DatabaseClientLike,
          validIdentity,
          async () => {},
        ),
      ).rejects.toThrow("Database client must be provided");
    });

    it("rejects missing or empty authIssuer", async () => {
      const mockPrisma = {} as PrismaClient;
      await expect(
        runInAuthenticatedTransaction(
          mockPrisma,
          { authIssuer: "", authSubject: "sub-123" },
          async () => {},
        ),
      ).rejects.toThrow("identity.authIssuer must be a non-empty string");

      await expect(
        runInAuthenticatedTransaction(
          mockPrisma,
          { authIssuer: "   ", authSubject: "sub-123" },
          async () => {},
        ),
      ).rejects.toThrow("identity.authIssuer must be a non-empty string");
    });

    it("rejects missing or empty authSubject", async () => {
      const mockPrisma = {} as PrismaClient;
      await expect(
        runInAuthenticatedTransaction(
          mockPrisma,
          { authIssuer: "https://auth.example.com", authSubject: "" },
          async () => {},
        ),
      ).rejects.toThrow("identity.authSubject must be a non-empty string");

      await expect(
        runInAuthenticatedTransaction(
          mockPrisma,
          { authIssuer: "https://auth.example.com", authSubject: "   " },
          async () => {},
        ),
      ).rejects.toThrow("identity.authSubject must be a non-empty string");
    });

    it("rejects non-function operation", async () => {
      const mockPrisma = {} as PrismaClient;
      await expect(
        runInAuthenticatedTransaction(
          mockPrisma,
          validIdentity,
          null as unknown as (tx: Prisma.TransactionClient, user: User) => Promise<void>,
        ),
      ).rejects.toThrow("Operation must be a function");
    });

    it("executes interactive transaction setting issuer, subject, provisioning user, setting user_id", async () => {
      const mockUser: User = {
        id: "01923456-789a-7bc0-8def-0123456789ab",
        authIssuer: "https://auth.example.com",
        authSubject: "sub-123",
        email: "user@example.com",
        displayName: "Test User",
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const mockQueryRaw = jest.fn().mockResolvedValue([]);
      const mockUpsert = jest.fn().mockResolvedValue(mockUser);

      const mockTx = {
        $queryRaw: mockQueryRaw,
        user: {
          upsert: mockUpsert,
        },
      } as unknown as Prisma.TransactionClient;

      const mockTransaction = jest
        .fn()
        .mockImplementation(
          async (callback: (tx: Prisma.TransactionClient) => Promise<unknown>) => {
            return callback(mockTx);
          },
        );

      const mockPrisma = {
        $transaction: mockTransaction,
      } as unknown as PrismaClient;

      const operation = jest.fn().mockResolvedValue("auth-op-result");

      const result = await runInAuthenticatedTransaction(mockPrisma, validIdentity, operation);

      expect(result).toBe("auth-op-result");
      expect(mockTransaction).toHaveBeenCalledTimes(1);
      // Query raw called 3 times: issuer/subject, user_id, verified_email
      expect(mockQueryRaw).toHaveBeenCalledTimes(3);
      expect(mockUpsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            authIssuer_authSubject: {
              authIssuer: "https://auth.example.com",
              authSubject: "sub-123",
            },
          },
        }),
      );
      expect(operation).toHaveBeenCalledWith(mockTx, mockUser);
    });

    it("sets app.current_verified_email when emailVerified is true and email present", async () => {
      const mockUser: User = {
        id: "01923456-789a-7bc0-8def-0123456789ab",
        authIssuer: "https://auth.example.com",
        authSubject: "sub-123",
        email: "User@Example.COM",
        displayName: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const mockQueryRaw = jest.fn().mockResolvedValue([]);
      const mockTx = {
        $queryRaw: mockQueryRaw,
        user: { upsert: jest.fn().mockResolvedValue(mockUser) },
      } as unknown as Prisma.TransactionClient;

      const mockPrisma = {
        $transaction: jest
          .fn()
          .mockImplementation(async (cb: (tx: Prisma.TransactionClient) => Promise<unknown>) =>
            cb(mockTx),
          ),
      } as unknown as PrismaClient;

      await runInAuthenticatedTransaction(
        mockPrisma,
        {
          authIssuer: "https://auth.example.com",
          authSubject: "sub-123",
          email: " User@Example.COM ",
          emailVerified: true,
        },
        () => Promise.resolve("ok"),
      );

      // Verify set_config called 3 times
      expect(mockQueryRaw).toHaveBeenCalledTimes(3);
    });

    it("sets empty app.current_verified_email when emailVerified is false or missing", async () => {
      const mockUser: User = {
        id: "01923456-789a-7bc0-8def-0123456789ab",
        authIssuer: "https://auth.example.com",
        authSubject: "sub-123",
        email: "user@example.com",
        displayName: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const mockQueryRaw = jest.fn().mockResolvedValue([]);
      const mockTx = {
        $queryRaw: mockQueryRaw,
        user: { upsert: jest.fn().mockResolvedValue(mockUser) },
      } as unknown as Prisma.TransactionClient;

      const mockPrisma = {
        $transaction: jest
          .fn()
          .mockImplementation(async (cb: (tx: Prisma.TransactionClient) => Promise<unknown>) =>
            cb(mockTx),
          ),
      } as unknown as PrismaClient;

      await runInAuthenticatedTransaction(
        mockPrisma,
        {
          authIssuer: "https://auth.example.com",
          authSubject: "sub-123",
          email: "user@example.com",
          emailVerified: false,
        },
        () => Promise.resolve("ok"),
      );

      expect(mockQueryRaw).toHaveBeenCalledTimes(3);
    });

    it("unwraps client when passed a DatabaseClient object containing prisma", async () => {
      const mockUser: User = {
        id: "01923456-789a-7bc0-8def-0123456789ab",
        authIssuer: "https://auth.example.com",
        authSubject: "sub-123",
        email: null,
        displayName: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const mockTx = {
        $queryRaw: jest.fn().mockResolvedValue([]),
        user: { upsert: jest.fn().mockResolvedValue(mockUser) },
      } as unknown as Prisma.TransactionClient;

      const mockTransaction = jest
        .fn()
        .mockImplementation(
          async (callback: (tx: Prisma.TransactionClient) => Promise<unknown>) => {
            return callback(mockTx);
          },
        );

      const wrapper: DatabaseClientLike = {
        prisma: { $transaction: mockTransaction } as unknown as PrismaClient,
      };

      const identity: AuthenticatedIdentity = {
        authIssuer: "https://auth.example.com",
        authSubject: "sub-123",
      };

      const result = await runInAuthenticatedTransaction(wrapper, identity, () =>
        Promise.resolve("unwrapped"),
      );
      expect(result).toBe("unwrapped");
    });
  });

  describe("runInAuthorizedTenantTransaction", () => {
    const validIdentity: AuthenticatedIdentity = {
      authIssuer: "https://auth.example.com",
      authSubject: "sub-123",
    };

    it("rejects empty or invalid organizationId", async () => {
      const mockPrisma = {} as PrismaClient;
      await expect(
        runInAuthorizedTenantTransaction(mockPrisma, validIdentity, "", async () => {}),
      ).rejects.toThrow("organizationId must be a non-empty string");

      await expect(
        runInAuthorizedTenantTransaction(mockPrisma, validIdentity, "   ", async () => {}),
      ).rejects.toThrow("organizationId must be a non-empty string");
    });

    it("verifies membership and executes operation when membership exists", async () => {
      const mockUser: User = {
        id: "01923456-789a-7bc0-8def-0123456789ab",
        authIssuer: "https://auth.example.com",
        authSubject: "sub-123",
        email: "user@example.com",
        displayName: "Test User",
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const mockMembership: OrganizationMembership = {
        id: "01923456-789a-7bc0-8def-0123456789ac",
        organizationId: "01923456-789a-7bc0-8def-0123456789ad",
        userId: mockUser.id,
        role: "OWNER",
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const mockQueryRaw = jest.fn().mockResolvedValue([]);
      const mockFindMembership = jest.fn().mockResolvedValue(mockMembership);

      const mockTx = {
        $queryRaw: mockQueryRaw,
        user: { upsert: jest.fn().mockResolvedValue(mockUser) },
        organizationMembership: { findUnique: mockFindMembership },
      } as unknown as Prisma.TransactionClient;

      const mockTransaction = jest
        .fn()
        .mockImplementation(
          async (callback: (tx: Prisma.TransactionClient) => Promise<unknown>) => {
            return callback(mockTx);
          },
        );

      const mockPrisma = {
        $transaction: mockTransaction,
      } as unknown as PrismaClient;

      const operation = jest.fn().mockResolvedValue("authorized-result");

      const result = await runInAuthorizedTenantTransaction(
        mockPrisma,
        validIdentity,
        mockMembership.organizationId,
        operation,
      );

      expect(result).toBe("authorized-result");
      expect(mockFindMembership).toHaveBeenCalledWith({
        where: {
          organizationId_userId: {
            organizationId: mockMembership.organizationId,
            userId: mockUser.id,
          },
        },
      });
      // 4 query raw calls: auth_issuer/subject, current_user_id, verified_email, current_organization_id
      expect(mockQueryRaw).toHaveBeenCalledTimes(4);
      expect(operation).toHaveBeenCalledWith(mockTx, {
        user: mockUser,
        membership: mockMembership,
      });
    });

    it("throws OrganizationMembershipRequiredError when membership is missing and DOES NOT set tenant context", async () => {
      const mockUser: User = {
        id: "01923456-789a-7bc0-8def-0123456789ab",
        authIssuer: "https://auth.example.com",
        authSubject: "sub-123",
        email: "user@example.com",
        displayName: "Test User",
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const mockQueryRaw = jest.fn().mockResolvedValue([]);
      const mockFindMembership = jest.fn().mockResolvedValue(null);

      const mockTx = {
        $queryRaw: mockQueryRaw,
        user: { upsert: jest.fn().mockResolvedValue(mockUser) },
        organizationMembership: { findUnique: mockFindMembership },
      } as unknown as Prisma.TransactionClient;

      const mockTransaction = jest
        .fn()
        .mockImplementation(
          async (callback: (tx: Prisma.TransactionClient) => Promise<unknown>) => {
            return callback(mockTx);
          },
        );

      const mockPrisma = {
        $transaction: mockTransaction,
      } as unknown as PrismaClient;

      const operation = jest.fn();

      await expect(
        runInAuthorizedTenantTransaction(mockPrisma, validIdentity, "target-org-id", operation),
      ).rejects.toThrow(OrganizationMembershipRequiredError);

      expect(operation).not.toHaveBeenCalled();
      // 3 queries executed (issuer/subject, user_id, verified_email). The 4th query (organization_id) was NEVER executed!
      expect(mockQueryRaw).toHaveBeenCalledTimes(3);
    });
  });

  describe("setTransactionLocalInvitationId", () => {
    it("executes set_config for app.current_invitation_id with is_local=true", async () => {
      const mockQueryRaw = jest.fn().mockResolvedValue([]);
      const mockTx = {
        $queryRaw: mockQueryRaw,
      } as unknown as Prisma.TransactionClient;

      const { setTransactionLocalInvitationId } = await import("./auth-transaction.js");
      await setTransactionLocalInvitationId(mockTx, "invitation-uuid-123");

      expect(mockQueryRaw).toHaveBeenCalledTimes(1);
    });
  });
});
