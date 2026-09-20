// ==============================================================================
// DatabaseModule Unit & Provider/Lifecycle Proof Tests
// Proves DATABASE_CLIENT singleton resolution, provider identity, lifecycle
// ownership, lack of proxying, and single PrismaClient construction.
// ==============================================================================

import * as util from "node:util";
import { Scope } from "@nestjs/common";
import { Test, TestingModule } from "@nestjs/testing";
import { PrismaClient } from "@procureflow/database";
import { PrismaOrganizationRepository } from "../organizations/infrastructure/prisma-organization.repository.js";
import { DatabaseModule, databaseClientProvider } from "./database.module.js";
import { DatabaseService } from "./database.service.js";
import { DATABASE_CLIENT, DATABASE_CONFIG } from "./database.tokens.js";

// Mock @procureflow/database createDatabaseClient factory
jest.mock("@procureflow/database", () => {
  const original =
    jest.requireActual<typeof import("@procureflow/database")>("@procureflow/database");
  return {
    ...original,
    createDatabaseClient: jest.fn(),
  };
});

import { createDatabaseClient } from "@procureflow/database";

describe("DatabaseModule & Provider Lifecycle Invariants", () => {
  const mockCreateDatabaseClient = createDatabaseClient as jest.MockedFunction<
    typeof createDatabaseClient
  >;

  let mockPrismaInstance: PrismaClient;
  let mockPoolEnd: jest.Mock;
  let mockPrismaDisconnect: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();

    mockPrismaDisconnect = jest.fn().mockResolvedValue(undefined);
    mockPoolEnd = jest.fn().mockResolvedValue(undefined);

    // Create a real PrismaClient-like class instance (not a Proxy)
    class PrismaClientInstance {
      $disconnect = mockPrismaDisconnect;
      $queryRaw = jest.fn().mockResolvedValue([{ 1: 1 }]);
      organization = {
        create: jest.fn().mockResolvedValue({ id: "org-1" }),
      };
    }

    mockPrismaInstance = new PrismaClientInstance() as unknown as PrismaClient;

    mockCreateDatabaseClient.mockImplementation(() => ({
      prisma: mockPrismaInstance,
      pool: {
        end: mockPoolEnd,
      } as unknown as ReturnType<typeof createDatabaseClient>["pool"],
      close: jest.fn(),
    }));
  });

  describe("Provider Identity, Singleton Scope & Disconnect Ownership", () => {
    let module: TestingModule;
    let clientFromInjector1: PrismaClient;
    let clientFromInjector2: PrismaClient;
    let databaseService: DatabaseService;
    let organizationRepository: PrismaOrganizationRepository;

    beforeEach(async () => {
      module = await Test.createTestingModule({
        imports: [DatabaseModule],
        providers: [PrismaOrganizationRepository],
      })
        .overrideProvider(DATABASE_CONFIG)
        .useValue({
          databaseUrl: "postgresql://procureflow_app:secret@127.0.0.1:64320/procureflow",
        })
        .compile();

      clientFromInjector1 = module.get<PrismaClient>(DATABASE_CLIENT);
      clientFromInjector2 = module.get<PrismaClient>(DATABASE_CLIENT);
      databaseService = module.get<DatabaseService>(DatabaseService);
      organizationRepository = module.get<PrismaOrganizationRepository>(
        PrismaOrganizationRepository,
      );
    });

    it("1. DATABASE_CLIENT resolves to one identical client instance per Nest app context", () => {
      expect(clientFromInjector1).toBeDefined();
      expect(clientFromInjector2).toBeDefined();
      expect(clientFromInjector1).toBe(clientFromInjector2);
    });

    it("2. DatabaseService receives and uses that same client instance", () => {
      expect(databaseService.getClient()).toBe(clientFromInjector1);
    });

    it("3. PrismaOrganizationRepository receives that same client instance directly", () => {
      const repoClient = (organizationRepository as unknown as { client: PrismaClient }).client;
      expect(repoClient).toBe(clientFromInjector1);
    });

    it("4. databaseClientProvider is not request/transient scoped (defaults to singleton)", () => {
      expect(databaseClientProvider.scope).toBeUndefined();
      // Scope.DEFAULT in NestJS is undefined on standard factory providers
      expect(databaseClientProvider.scope !== Scope.REQUEST).toBe(true);
      expect(databaseClientProvider.scope !== Scope.TRANSIENT).toBe(true);
    });

    it("5. DatabaseService remains the sole disconnect and shutdown lifecycle owner", async () => {
      // PrismaOrganizationRepository owns zero lifecycle cleanup hooks
      const repoRecords = organizationRepository as unknown as Record<string, unknown>;
      expect(repoRecords["close"]).toBeUndefined();
      expect(repoRecords["onApplicationShutdown"]).toBeUndefined();
      expect(repoRecords["onModuleDestroy"]).toBeUndefined();

      // DatabaseService executes disconnect and ends the pool
      await databaseService.close();
      expect(mockPrismaDisconnect).toHaveBeenCalledTimes(1);
      expect(mockPoolEnd).toHaveBeenCalledTimes(1);

      // Invoking disconnect a second time is an idempotent no-op
      await clientFromInjector1.$disconnect();
      expect(mockPrismaDisconnect).toHaveBeenCalledTimes(1);
      expect(mockPoolEnd).toHaveBeenCalledTimes(1);
    });

    it("6. Proves no proxy exists on DATABASE_CLIENT", () => {
      expect(util.types.isProxy(clientFromInjector1)).toBe(false);
      expect(clientFromInjector1.constructor.name).toBe("PrismaClientInstance");
    });

    it("7. Proves no duplicate PrismaClient construction occurs", () => {
      expect(mockCreateDatabaseClient).toHaveBeenCalledTimes(1);
    });
  });

  describe("Unconfigured / Null Database Configuration", () => {
    it("safely provisions fallback connection string without crashing bootstrap", async () => {
      const module = await Test.createTestingModule({
        imports: [DatabaseModule],
      })
        .overrideProvider(DATABASE_CONFIG)
        .useValue(null)
        .compile();

      const client = module.get<PrismaClient>(DATABASE_CLIENT);
      expect(client).toBeDefined();
      expect(mockCreateDatabaseClient).toHaveBeenCalledWith({
        connectionString: "postgresql://unconfigured:5432/unconfigured",
      });
    });
  });
});
