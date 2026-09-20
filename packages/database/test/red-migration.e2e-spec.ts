import { PostgreSqlContainer, StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import pg from "pg";
import { createDatabaseClient, DatabaseClient } from "../src/index.js";

const { Client } = pg;

describe("PF-05 RED Integration Proof: Organizations Table Absent Before Migration", () => {
  let container: StartedPostgreSqlContainer;
  let connectionUri: string;
  let dbClient: DatabaseClient;

  beforeAll(async () => {
    // 1. Start disposable real PostgreSQL 18.6 container
    container = await new PostgreSqlContainer("postgres:18.6-bookworm")
      .withDatabase("procureflow")
      .withUsername("procureflow_app")
      .withPassword("procureflow_app_pass")
      .start();

    connectionUri = container.getConnectionUri();
    dbClient = createDatabaseClient({ connectionString: connectionUri });
  }, 120000);

  afterAll(async () => {
    if (dbClient) {
      await dbClient.close();
    }
    if (container) {
      await container.stop();
    }
  }, 60000);

  it("fails natively via SQLSTATE 42P01 because organizations table does not exist", async () => {
    const rawClient = new Client({ connectionString: connectionUri });
    await rawClient.connect();

    try {
      let nativeErr: { code?: string; message?: string } | undefined;
      try {
        await rawClient.query("SELECT * FROM organizations;");
      } catch (err: unknown) {
        nativeErr = err as { code?: string; message?: string };
      }
      expect(nativeErr).toBeDefined();
      expect(nativeErr?.code).toBe("42P01");
      expect(nativeErr?.message).toContain('relation "organizations" does not exist');
    } finally {
      await rawClient.end();
    }
  });

  it("fails via Prisma Client with table-not-found error because schema is unmigrated", async () => {
    await expect(dbClient.prisma.organization.findMany()).rejects.toThrow(
      /table.*organizations.*does not exist|relation.*organizations.*does not exist/i,
    );
  });
});
