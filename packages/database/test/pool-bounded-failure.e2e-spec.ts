import { PostgreSqlContainer, StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import pg from "pg";

const { Pool } = pg;

describe("PF-05 Bounded Pool Failure Drill", () => {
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

  it("exhausts bounded pool, times out on acquisition, and recovers cleanly upon release", async () => {
    // 1. Create a deliberately small, bounded pool with fast acquisition timeout
    const boundedPool = new Pool({
      connectionString: connectionUri,
      max: 2,
      min: 0,
      connectionTimeoutMillis: 500,
    });

    try {
      // 2. Checkout all available clients in the pool
      const client1 = await boundedPool.connect();
      const client2 = await boundedPool.connect();

      expect(boundedPool.totalCount).toBe(2);
      expect(boundedPool.waitingCount).toBe(0);

      // 3. Attempt to acquire a 3rd client — must fail fail-closed with timeout
      const acquisitionStartTime = Date.now();
      let timeoutErr: { message?: string } | undefined;
      try {
        await boundedPool.connect();
      } catch (err: unknown) {
        timeoutErr = err as { message?: string };
      }
      expect(timeoutErr).toBeDefined();
      expect(timeoutErr?.message).toMatch(/timeout exceeded when trying to connect|timeout/i);
      const elapsed = Date.now() - acquisitionStartTime;
      expect(elapsed).toBeGreaterThanOrEqual(400);

      // 4. Release checked-out clients back to the pool
      client1.release();
      client2.release();

      // 5. Assert the pool recovers and can immediately serve subsequent requests
      const client3 = await boundedPool.connect();
      const result = await client3.query<{ recovered: number }>("SELECT 1 AS recovered;");
      expect(result.rows[0]?.recovered).toBe(1);
      client3.release();
    } finally {
      await boundedPool.end();
    }
  });
});
