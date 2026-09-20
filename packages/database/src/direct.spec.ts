import { createDirectClient, createDirectPool } from "./direct.js";

describe("Direct Connection Helpers", () => {
  it("creates a direct pg.Pool with default configuration and custom options", async () => {
    const defaultPool = createDirectPool();
    expect(defaultPool).toBeDefined();
    await defaultPool.end();

    const customPool = createDirectPool("postgresql://custom_user:pass@127.0.0.1:54320/custom_db", {
      max: 2,
      min: 1,
      connectionTimeoutMillis: 1000,
    });
    expect(customPool).toBeDefined();
    await customPool.end();
  });

  it("creates a direct pg.Client with default and explicit connection strings", () => {
    const defaultClient = createDirectClient();
    expect(defaultClient).toBeDefined();

    const customClient = createDirectClient(
      "postgresql://custom_user:pass@127.0.0.1:54320/custom_db",
    );
    expect(customClient).toBeDefined();
  });
});
