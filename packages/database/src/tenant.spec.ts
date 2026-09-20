import { runInTenantTransaction, type TenantTransactionClient } from "./tenant.js";
import { type Prisma, type PrismaClient } from "./generated/prisma/client.js";

describe("runInTenantTransaction unit tests", () => {
  it("rejects invalid or missing client", async () => {
    await expect(
      runInTenantTransaction(null as unknown as TenantTransactionClient, "123", async () => {}),
    ).rejects.toThrow("Database client must be provided");
  });

  it("rejects non-string or empty organizationId", async () => {
    const mockPrisma = {} as PrismaClient;

    await expect(runInTenantTransaction(mockPrisma, "", async () => {})).rejects.toThrow(
      "organizationId must be a non-empty string",
    );

    await expect(runInTenantTransaction(mockPrisma, "   ", async () => {})).rejects.toThrow(
      "organizationId must be a non-empty string",
    );

    await expect(
      runInTenantTransaction(mockPrisma, null as unknown as string, async () => {}),
    ).rejects.toThrow("organizationId must be a non-empty string");
  });

  it("rejects non-function operation", async () => {
    const mockPrisma = {} as PrismaClient;
    await expect(
      runInTenantTransaction(mockPrisma, "org-123", null as unknown as () => Promise<void>),
    ).rejects.toThrow("Tenant transaction operation must be a function");
  });

  it("executes interactive transaction setting transaction-local context", async () => {
    const mockQueryRaw = jest.fn().mockResolvedValue([{ set_config: "org-123" }]);
    const mockTx = {
      $queryRaw: mockQueryRaw,
    } as unknown as Prisma.TransactionClient;

    const mockTransaction = jest
      .fn<Promise<string>, [(tx: Prisma.TransactionClient) => Promise<string>]>()
      .mockImplementation(async (callback) => {
        return callback(mockTx);
      });

    const mockPrisma = {
      $transaction: mockTransaction,
    } as unknown as PrismaClient;

    const operation = jest.fn().mockResolvedValue("operation-result");

    const result = await runInTenantTransaction(mockPrisma, "org-123", operation);

    expect(result).toBe("operation-result");
    expect(mockTransaction).toHaveBeenCalledTimes(1);
    expect(mockQueryRaw).toHaveBeenCalledTimes(1);
    expect(operation).toHaveBeenCalledWith(mockTx);
  });

  it("unwraps client when passed a DatabaseClient object containing prisma", async () => {
    const mockQueryRaw = jest.fn().mockResolvedValue([{ set_config: "org-456" }]);
    const mockTx = {
      $queryRaw: mockQueryRaw,
    } as unknown as Prisma.TransactionClient;

    const mockTransaction = jest
      .fn<
        Promise<{ readonly id: string }>,
        [(tx: Prisma.TransactionClient) => Promise<{ readonly id: string }>]
      >()
      .mockImplementation(async (callback) => {
        return callback(mockTx);
      });

    const mockPrisma = {
      $transaction: mockTransaction,
    } as unknown as PrismaClient;

    const dbClient = { prisma: mockPrisma };
    const operation = jest.fn().mockResolvedValue({ id: "supplier-1" });

    const result = await runInTenantTransaction(dbClient, "org-456", operation);

    expect(result).toEqual({ id: "supplier-1" });
    expect(mockTransaction).toHaveBeenCalledTimes(1);
    expect(operation).toHaveBeenCalledWith(mockTx);
  });
});
