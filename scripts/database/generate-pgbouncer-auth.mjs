#!/usr/bin/env node
// ==============================================================================
// generate-pgbouncer-auth.mjs
//
// Generates the local runtime infra/pgbouncer/userlist.txt from
// infra/pgbouncer/userlist.txt.template and environment variables.
// The generated file is gitignored and must never be committed.
// ==============================================================================

import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../..");

const templatePath = path.join(repoRoot, "infra/pgbouncer/userlist.txt.template");
const targetPath = path.join(repoRoot, "infra/pgbouncer/userlist.txt");

if (!fs.existsSync(templatePath)) {
  console.error(`[FAIL] Template not found: ${templatePath}`);
  process.exit(1);
}

const appPassword = process.env.PROCUREFLOW_APP_PASSWORD || "procureflow_app_pass";
const postgresPassword = process.env.POSTGRES_PASSWORD || "procureflow_dev_postgres_secret";

const template = fs.readFileSync(templatePath, "utf-8");
const rendered = template
  .replace(/\$\{PROCUREFLOW_APP_PASSWORD\}/g, appPassword)
  .replace(/\$\{POSTGRES_PASSWORD\}/g, postgresPassword);

fs.writeFileSync(targetPath, rendered, { mode: 0o600 });
console.log(
  `[PASS] Generated ${path.relative(repoRoot, targetPath)} with restricted permissions (0600)`,
);
