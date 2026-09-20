import { PostgreSqlContainer, StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import pg from "pg";

const { Client } = pg;

describe("PF-05 WAL & Durability Baseline Operational Drill", () => {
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

    await client.query("CREATE TABLE wal_drill_table (id SERIAL PRIMARY KEY, note TEXT);");
  }, 120000);

  afterAll(async () => {
    if (client) {
      await client.end();
    }
    if (container) {
      await container.stop();
    }
  }, 60000);

  it("verifies authoritative durability settings", async () => {
    const fsync = await client.query<{ fsync: string }>("SHOW fsync;");
    expect(fsync.rows[0]?.fsync).toBe("on");

    const fullPageWrites = await client.query<{ full_page_writes: string }>(
      "SHOW full_page_writes;",
    );
    expect(fullPageWrites.rows[0]?.full_page_writes).toBe("on");

    const syncCommit = await client.query<{ synchronous_commit: string }>(
      "SHOW synchronous_commit;",
    );
    expect(syncCommit.rows[0]?.synchronous_commit).toBe("on");

    const walLevel = await client.query<{ wal_level: string }>("SHOW wal_level;");
    expect(walLevel.rows[0]?.wal_level).toBe("replica");
  });

  it("observes pg_stat_wal activity increase following committed transactions", async () => {
    // 1. Capture initial WAL statistics
    const initialWal = await client.query<{
      wal_records: string;
      wal_bytes: string;
    }>("SELECT wal_records, wal_bytes FROM pg_stat_wal;");

    const initialRecords = BigInt(initialWal.rows[0]?.wal_records || "0");
    const initialBytes = BigInt(initialWal.rows[0]?.wal_bytes || "0");

    // 2. Perform committed transactions
    for (let i = 0; i < 20; i++) {
      await client.query("INSERT INTO wal_drill_table (note) VALUES ($1);", [
        `wal_payload_test_${i}_${Date.now()}`,
      ]);
    }

    // 3. Force stats flush and capture post-transaction WAL statistics
    await client.query("SELECT pg_stat_force_next_flush();").catch(() => {});
    const postWal = await client.query<{
      wal_records: string;
      wal_bytes: string;
    }>("SELECT wal_records, wal_bytes FROM pg_stat_wal;");

    const postRecords = BigInt(postWal.rows[0]?.wal_records || "0");
    const postBytes = BigInt(postWal.rows[0]?.wal_bytes || "0");

    expect(postRecords).toBeGreaterThan(initialRecords);
    expect(postBytes).toBeGreaterThan(initialBytes);
  });
});
