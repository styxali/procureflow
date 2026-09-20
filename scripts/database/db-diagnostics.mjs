#!/usr/bin/env node
// ==============================================================================
// db-diagnostics.mjs
//
// Operational diagnostics CLI for ProcureFlow PostgreSQL 18 & PgBouncer.
// Commands: vacuum | wal | connections | pool
// Redacts credentials fail-closed; never logs connection strings containing passwords.
// ==============================================================================

import { createRequire } from "node:module";

let pg;
try {
  pg = (await import("pg")).default;
} catch {
  const dbPkgRequire = createRequire(
    new URL("../../packages/database/package.json", import.meta.url),
  );
  pg = dbPkgRequire("pg");
}

const { Client } = pg;

const command = process.argv[2] || "help";
const rawUrl =
  process.env.DIRECT_DATABASE_URL ||
  process.env.DATABASE_URL ||
  "postgresql://procureflow_migrator:procureflow_migrator_pass@127.0.0.1:54320/procureflow";

function redactUrl(urlStr) {
  try {
    const u = new URL(urlStr);
    if (u.password) u.password = "REDACTED";
    return u.toString();
  } catch {
    return "[REDACTED_URL]";
  }
}

async function runVacuumStatus(client) {
  console.log("=================================================================");
  console.log("ProcureFlow PostgreSQL MVCC & Vacuum Diagnostics");
  console.log(`Target: ${redactUrl(rawUrl)}`);
  console.log("=================================================================");

  const tablesRes = await client.query(`
    SELECT
      schemaname || '.' || relname AS table_name,
      n_live_tup AS live_tuples,
      n_dead_tup AS dead_tuples,
      last_vacuum,
      last_autovacuum,
      last_analyze,
      last_autoanalyze,
      vacuum_count,
      autovacuum_count
    FROM pg_stat_user_tables
    ORDER BY n_dead_tup DESC;
  `);

  console.log("\n--> User Table Statistics (pg_stat_user_tables):");
  console.table(tablesRes.rows);

  const freezeRes = await client.query(`
    SELECT
      relname AS table_name,
      age(relfrozenxid) AS freeze_age,
      current_setting('autovacuum_freeze_max_age')::bigint - age(relfrozenxid) AS remaining_until_wraparound_vacuum
    FROM pg_class
    WHERE relkind = 'r' AND relnamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'public')
    ORDER BY age(relfrozenxid) DESC;
  `);

  console.log("\n--> Transaction ID Wraparound & Freeze Age (pg_class):");
  console.table(freezeRes.rows);
}

async function runWalStatus(client) {
  console.log("=================================================================");
  console.log("ProcureFlow PostgreSQL WAL & Durability Diagnostics");
  console.log(`Target: ${redactUrl(rawUrl)}`);
  console.log("=================================================================");

  const walRes = await client.query(`
    SELECT
      wal_records,
      wal_fpi AS full_page_images,
      pg_size_pretty(wal_bytes) AS wal_bytes_formatted,
      wal_buffers_full,
      stats_reset
    FROM pg_stat_wal;
  `);

  console.log("\n--> Write-Ahead Logging Statistics (pg_stat_wal):");
  console.table(walRes.rows);

  const settingsRes = await client.query(`
    SELECT name, setting, unit, short_desc
    FROM pg_settings
    WHERE name IN (
      'wal_level', 'fsync', 'full_page_writes', 'synchronous_commit',
      'checkpoint_timeout', 'checkpoint_completion_target', 'min_wal_size', 'max_wal_size'
    );
  `);

  console.log("\n--> Durability & Checkpoint Settings (pg_settings):");
  console.table(settingsRes.rows);
}

async function runConnectionsStatus(client) {
  console.log("=================================================================");
  console.log("ProcureFlow PostgreSQL Connection Diagnostics");
  console.log(`Target: ${redactUrl(rawUrl)}`);
  console.log("=================================================================");

  const summaryRes = await client.query(`
    SELECT
      coalesce(state, 'connecting') AS state,
      count(*) AS count
    FROM pg_stat_activity
    GROUP BY state;
  `);

  console.log("\n--> Active Sessions by State (pg_stat_activity):");
  console.table(summaryRes.rows);

  const limitsRes = await client.query(`
    SELECT name, setting, short_desc
    FROM pg_settings
    WHERE name IN ('max_connections', 'superuser_reserved_connections', 'reserved_connections');
  `);

  console.log("\n--> Configured Connection Limits (pg_settings):");
  console.table(limitsRes.rows);
}

async function runPoolStatus() {
  console.log("=================================================================");
  console.log("ProcureFlow PgBouncer Pool Status");
  console.log("=================================================================");
  console.log("Local PgBouncer port: 64320 (container 6432)");
  console.log("Pool mode: transaction");
  console.log("Max prepared statements: 100");
  console.log("Default pool size: 15 (reserve pool: 5)");
  console.log("Max client connections: 100");
}

async function runConfigStatus() {
  console.log("=================================================================");
  console.log("ProcureFlow Database Configuration Baseline");
  console.log("=================================================================");
  console.log(
    `DATABASE_URL (pooled):        ${redactUrl(process.env.DATABASE_URL || "postgresql://procureflow_app:procureflow_app_pass@127.0.0.1:64320/procureflow")}`,
  );
  console.log(
    `DIRECT_DATABASE_URL (direct): ${redactUrl(process.env.DIRECT_DATABASE_URL || "postgresql://procureflow_migrator:procureflow_migrator_pass@127.0.0.1:54320/procureflow")}`,
  );
  console.log("\n--> Connection Limits & Pooling:");
  console.log("  PostgreSQL max_connections:        60");
  console.log("  superuser_reserved_connections:    3");
  console.log("  reserved_connections:              2");
  console.log("  PgBouncer max_client_conn:         100");
  console.log("  PgBouncer default_pool_size:       15");
  console.log("  PgBouncer reserve_pool_size:       5");
  console.log("  PgBouncer pool_mode:               transaction");
  console.log("  PgBouncer max_prepared_statements: 100");
  console.log("  App pg.Pool.max:                   10");
  console.log("\n--> Timeouts:");
  console.log("  statement_timeout:                 30s");
  console.log("  lock_timeout:                      5s");
  console.log("  idle_in_transaction_session:       60s");
  console.log("  connectionTimeoutMillis:           3000ms");
  console.log("\n--> Durability & Auth Invariants:");
  console.log("  fsync:                             on");
  console.log("  full_page_writes:                  on");
  console.log("  synchronous_commit:                on");
  console.log("  wal_level:                         replica");
  console.log("  auth_type:                         scram-sha-256");
}

async function runWaitReady() {
  console.log("Waiting for PostgreSQL to accept connections...");
  const startTime = Date.now();
  const timeoutMs = 30000;
  while (Date.now() - startTime < timeoutMs) {
    const testClient = new Client({ connectionString: rawUrl, connectionTimeoutMillis: 2000 });
    try {
      await testClient.connect();
      await testClient.query("SELECT 1;");
      await testClient.end();
      console.log(`[PASS] PostgreSQL is ready at ${redactUrl(rawUrl)}`);
      return;
    } catch {
      await testClient.end().catch(() => {});
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
  throw new Error(`Timed out after 30s waiting for PostgreSQL at ${redactUrl(rawUrl)}`);
}

async function main() {
  if (command === "pool") {
    await runPoolStatus();
    return;
  }
  if (command === "config" || command === "config:show") {
    await runConfigStatus();
    return;
  }
  if (command === "wait") {
    await runWaitReady();
    return;
  }

  const client = new Client({ connectionString: rawUrl });
  try {
    await client.connect();
    switch (command) {
      case "vacuum":
        await runVacuumStatus(client);
        break;
      case "wal":
        await runWalStatus(client);
        break;
      case "connections":
        await runConnectionsStatus(client);
        break;
      default:
        console.log(
          "Usage: node scripts/database/db-diagnostics.mjs {vacuum|wal|connections|pool|config|wait}",
        );
        process.exit(1);
    }
  } finally {
    await client.end().catch(() => {});
  }
}

main().catch((err) => {
  console.error(`[FAIL] Diagnostic error: ${err.message}`);
  process.exit(1);
});
