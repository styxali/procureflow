import { TenantAccessService } from "./tenant-access.service.js";
import { AuthenticatedPrincipal } from "../auth/authenticated-principal.js";
import { type PrismaClient } from "@procureflow/database";

describe("TenantAccessService", () => {
  it("delegates to runInAuthorizedTenantTransaction with mapped principal", async () => {
    const mockClient = {
      $transaction: jest
        .fn()
        .mockImplementation(async (callback: (tx: unknown) => Promise<unknown>) => {
          const tx = {
            $queryRaw: jest.fn().mockResolvedValue([]),
            user: {
              upsert: jest.fn().mockResolvedValue({ id: "user-uuid" }),
            },
            organizationMembership: {
              findUnique: jest.fn().mockResolvedValue({ id: "membership-uuid" }),
            },
          };
          return callback(tx);
        }),
    } as unknown as PrismaClient;

    const service = new TenantAccessService(mockClient);

    const principal = new AuthenticatedPrincipal({
      authIssuer: "https://auth.example.com",
      authSubject: "sub-123",
      email: "alice@example.com",
      displayName: "Alice",
    });

    const operation = jest.fn().mockResolvedValue("tenant-result");

    const result = await service.run(principal, "org-uuid", operation);

    expect(result).toBe("tenant-result");
    expect(operation).toHaveBeenCalled();
  });
});
