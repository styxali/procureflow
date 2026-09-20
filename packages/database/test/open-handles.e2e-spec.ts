import { PostgreSqlContainer, StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { createDatabaseClient } from "../src/index.js";

describe("PF-05 Resource Cleanup & Open Handles Verification", () => {
  let container: StartedPostgreSqlContainer;
  let connectionUri: string;

  beforeAll(async () => {
    container = await new PostgreSqlContainer("postgres:18.6-bookworm")
      .withDatabase("procureflow")
      .withUsername("procureflow_app")
      .withPassword("app_secret_pass")
      .start();

    connectionUri = container.getConnectionUri();
  }, 120000);

  afterAll(async () => {
    if (container) {
      await container.stop();
    }
  }, 60000);

  it("closes all database clients and underlying connection pools without leaving open handles", async () => {
    const client1 = createDatabaseClient({ connectionString: connectionUri });
    const client2 = createDatabaseClient({ connectionString: connectionUri });

    // Execute trivial queries to check out and check in pool connections
    const res1 = await client1.pool.query<{ alive: number }>("SELECT 1 AS alive;");
    const res2 = await client2.pool.query<{ alive: number }>("SELECT 2 AS alive;");

    expect(res1.rows[0]?.alive).toBe(1);
    expect(res2.rows[0]?.alive).toBe(2);

    // Explicitly dispose both clients
    await client1.close();
    await client2.close();

    expect(client1.pool.ending).toBe(true);
    expect(client2.pool.ending).toBe(true);
  });
});
