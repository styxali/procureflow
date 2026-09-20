import { createDatabaseClient } from "./client.js";

describe("Runtime Database Client Factory", () => {
  it("creates a DatabaseClient with default options and disposes cleanly", async () => {
    const client = createDatabaseClient();
    expect(client.prisma).toBeDefined();
    expect(client.pool).toBeDefined();

    await client.close();
  });

  it("creates a DatabaseClient with custom connectionString, poolConfig, and schema", async () => {
    const client = createDatabaseClient({
      connectionString: "postgresql://custom_app:pass@127.0.0.1:64320/custom_db",
      schema: "public",
      poolConfig: {
        max: 5,
        min: 1,
        connectionTimeoutMillis: 2000,
        idleTimeoutMillis: 5000,
        maxLifetimeSeconds: 60,
      },
    });

    expect(client.prisma).toBeDefined();
    expect(client.pool).toBeDefined();

    await client.close();
  });
});
