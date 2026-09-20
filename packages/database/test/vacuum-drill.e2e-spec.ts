import { PostgreSqlContainer, StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import pg from "pg";

const { Client } = pg;

describe("PF-05 MVCC Maintenance & Vacuum Operational Drill", () => {
  let container: StartedPostgreSqlContainer;
  let client: pg.Client;

  beforeAll(async () => {
    container = await new PostgreSqlContainer("postgres:18.6-bookworm")
      .withDatabase("procureflow")
      .withUsername("postgres")
      .withPassword("super_secret_pass")
      .start();

    client = new Client({ connectionString: container.getConnectionUri() });
    await client.connect();

    // Create a dedicated churn table for the drill
    await client.query(`
      CREATE TABLE vacuum_drill_table (
        id SERIAL PRIMARY KEY,
        data TEXT NOT NULL,
        counter INT NOT NULL
      );
    `);
  }, 120000);

  afterAll(async () => {
    if (client) {
      await client.end();
    }
    if (container) {
      await container.stop();
    }
  }, 60000);

  it("observes MVCC dead tuple churn, executes VACUUM (ANALYZE), and observes maintenance progression", async () => {
    // 1. Insert initial rows
    await client.query(`
      INSERT INTO vacuum_drill_table (data, counter)
      SELECT 'payload_' || g, g
      FROM generate_series(1, 100) g;
    `);

    // 2. Churn data (UPDATE and DELETE to generate dead tuples)
    await client.query(
      "UPDATE vacuum_drill_table SET data = data || '_updated' WHERE counter % 2 = 0;",
    );
    await client.query("DELETE FROM vacuum_drill_table WHERE counter % 4 = 0;");

    // 3. Initial manual ANALYZE to refresh statistics
    await client.query("ANALYZE vacuum_drill_table;");

    // 4. Inspect pg_stat_user_tables
    const beforeStats = await client.query<{
      n_live_tup: string;
      n_dead_tup: string;
      last_analyze: Date | null;
      last_vacuum: Date | null;
    }>(`
      SELECT n_live_tup, n_dead_tup, last_analyze, last_vacuum
      FROM pg_stat_user_tables
      WHERE relname = 'vacuum_drill_table';
    `);

    expect(beforeStats.rows[0]).toBeDefined();
    expect(Number(beforeStats.rows[0]?.n_live_tup)).toBeGreaterThan(0);
    expect(beforeStats.rows[0]?.last_analyze).not.toBeNull();

    // 5. Execute VACUUM (ANALYZE)
    await client.query("VACUUM (ANALYZE) vacuum_drill_table;");

    // 6. Inspect post-vacuum statistics
    const afterStats = await client.query<{
      last_vacuum: Date | null;
      last_analyze: Date | null;
    }>(`
      SELECT last_vacuum, last_analyze
      FROM pg_stat_user_tables
      WHERE relname = 'vacuum_drill_table';
    `);

    expect(afterStats.rows[0]?.last_vacuum).not.toBeNull();

    // 7. Inspect freeze age and transaction wraparound safety indicators
    const freezeRes = await client.query<{
      relname: string;
      freeze_age: string;
      autovacuum_freeze_max_age: string;
    }>(`
      SELECT
        c.relname,
        age(c.relfrozenxid) AS freeze_age,
        current_setting('autovacuum_freeze_max_age') AS autovacuum_freeze_max_age
      FROM pg_class c
      WHERE c.relname = 'vacuum_drill_table';
    `);

    expect(freezeRes.rows[0]).toBeDefined();
    const freezeAge = Number(freezeRes.rows[0]?.freeze_age);
    const maxAge = Number(freezeRes.rows[0]?.autovacuum_freeze_max_age);
    expect(freezeAge).toBeGreaterThanOrEqual(0);
    expect(freezeAge).toBeLessThan(maxAge);
  });
});
