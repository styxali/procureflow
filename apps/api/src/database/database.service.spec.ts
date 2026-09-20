import { Prisma, type PrismaClient } from "@procureflow/database";
import { DatabaseService } from "./database.service.js";

describe("DatabaseService Runtime Lifecycle", () => {
  let mockPrisma: {
    $queryRaw: jest.Mock;
    $disconnect: jest.Mock;
  };
  let service: DatabaseService;

  beforeEach(() => {
    jest.clearAllMocks();
    mockPrisma = {
      $queryRaw: jest.fn().mockResolvedValue([{ "?column?": 1 }]),
      $disconnect: jest.fn().mockResolvedValue(undefined),
    };
    service = new DatabaseService(mockPrisma as unknown as PrismaClient);
  });

  describe("getClient", () => {
    it("returns the injected PrismaClient instance", () => {
      const client = service.getClient();
      expect(client).toBe(mockPrisma);
    });
  });

  describe("ping", () => {
    it("executes SELECT 1 through Prisma queryRaw", async () => {
      await service.ping();
      expect(mockPrisma.$queryRaw).toHaveBeenCalledTimes(1);
      expect(mockPrisma.$queryRaw).toHaveBeenCalledWith(Prisma.sql`SELECT 1`);
    });

    it("propagates database query errors during ping", async () => {
      const dbError = new Error("Connection refused");
      mockPrisma.$queryRaw.mockRejectedValueOnce(dbError);

      await expect(service.ping()).rejects.toThrow("Connection refused");
    });
  });

  describe("close & shutdown hooks", () => {
    it("closes client on explicit close by invoking $disconnect", async () => {
      await service.close();
      expect(mockPrisma.$disconnect).toHaveBeenCalledTimes(1);

      // Calling close again is an idempotent no-op
      await service.close();
      expect(mockPrisma.$disconnect).toHaveBeenCalledTimes(1);
    });

    it("invokes close on onApplicationShutdown", async () => {
      await service.onApplicationShutdown();
      expect(mockPrisma.$disconnect).toHaveBeenCalledTimes(1);
    });

    it("invokes close on onModuleDestroy", async () => {
      await service.onModuleDestroy();
      expect(mockPrisma.$disconnect).toHaveBeenCalledTimes(1);
    });
  });
});
