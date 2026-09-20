import { DatabaseConfigError } from "./database.config.js";
import { DatabaseService } from "./database.service.js";

// Mock @procureflow/database client factory
jest.mock("@procureflow/database", () => {
  const original =
    jest.requireActual<typeof import("@procureflow/database")>("@procureflow/database");
  return {
    ...original,
    createDatabaseClient: jest.fn(),
  };
});

import { createDatabaseClient, Prisma } from "@procureflow/database";

describe("DatabaseService Runtime Lifecycle", () => {
  const mockCreateDatabaseClient = createDatabaseClient as jest.MockedFunction<
    typeof createDatabaseClient
  >;

  let mockPrisma: { $queryRaw: jest.Mock };
  let mockPool: { end: jest.Mock };
  let mockClose: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockPrisma = {
      $queryRaw: jest.fn().mockResolvedValue([{ "?column?": 1 }]),
    };
    mockPool = {
      end: jest.fn().mockResolvedValue(undefined),
    };
    mockClose = jest.fn().mockResolvedValue(undefined);

    mockCreateDatabaseClient.mockReturnValue({
      prisma: mockPrisma as unknown as ReturnType<typeof createDatabaseClient>["prisma"],
      pool: mockPool as unknown as ReturnType<typeof createDatabaseClient>["pool"],
      close: mockClose,
    });
  });

  describe("getClient", () => {
    it("throws DatabaseConfigError when config is missing or unconfigured", () => {
      const serviceNoConfig = new DatabaseService(null);
      expect(() => serviceNoConfig.getClient()).toThrow(DatabaseConfigError);
      expect(() => serviceNoConfig.getClient()).toThrow("DATABASE_URL is not configured");

      const serviceEmptyConfig = new DatabaseService({ databaseUrl: "" });
      expect(() => serviceEmptyConfig.getClient()).toThrow(DatabaseConfigError);
    });

    it("lazily creates client on first access and reuses singleton instance", () => {
      const service = new DatabaseService({
        databaseUrl: "postgresql://procureflow_app:secret@127.0.0.1:64320/procureflow",
      });

      expect(mockCreateDatabaseClient).not.toHaveBeenCalled();

      const client1 = service.getClient();
      expect(mockCreateDatabaseClient).toHaveBeenCalledTimes(1);
      expect(client1).toBeDefined();

      const client2 = service.getClient();
      expect(mockCreateDatabaseClient).toHaveBeenCalledTimes(1);
      expect(client2).toBe(client1);
    });
  });

  describe("ping", () => {
    it("executes SELECT 1 through Prisma queryRaw", async () => {
      const service = new DatabaseService({
        databaseUrl: "postgresql://procureflow_app:secret@127.0.0.1:64320/procureflow",
      });

      await service.ping();
      expect(mockPrisma.$queryRaw).toHaveBeenCalledTimes(1);
      expect(mockPrisma.$queryRaw).toHaveBeenCalledWith(Prisma.sql`SELECT 1`);
    });

    it("propagates database query errors during ping", async () => {
      const dbError = new Error("Connection refused");
      mockPrisma.$queryRaw.mockRejectedValueOnce(dbError);

      const service = new DatabaseService({
        databaseUrl: "postgresql://procureflow_app:secret@127.0.0.1:64320/procureflow",
      });

      await expect(service.ping()).rejects.toThrow("Connection refused");
    });
  });

  describe("close & shutdown hooks", () => {
    it("closes client on explicit close and resets client instance", async () => {
      const service = new DatabaseService({
        databaseUrl: "postgresql://procureflow_app:secret@127.0.0.1:64320/procureflow",
      });

      service.getClient();
      expect(mockCreateDatabaseClient).toHaveBeenCalledTimes(1);

      await service.close();
      expect(mockClose).toHaveBeenCalledTimes(1);

      // Calling close again when client is already null is a safe no-op
      await service.close();
      expect(mockClose).toHaveBeenCalledTimes(1);
    });

    it("invokes close on onApplicationShutdown", async () => {
      const service = new DatabaseService({
        databaseUrl: "postgresql://procureflow_app:secret@127.0.0.1:64320/procureflow",
      });

      service.getClient();
      await service.onApplicationShutdown();
      expect(mockClose).toHaveBeenCalledTimes(1);
    });

    it("invokes close on onModuleDestroy", async () => {
      const service = new DatabaseService({
        databaseUrl: "postgresql://procureflow_app:secret@127.0.0.1:64320/procureflow",
      });

      service.getClient();
      await service.onModuleDestroy();
      expect(mockClose).toHaveBeenCalledTimes(1);
    });
  });
});
