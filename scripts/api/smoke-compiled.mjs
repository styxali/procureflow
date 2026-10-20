#!/usr/bin/env node
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import http from "node:http";
import net from "node:net";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../..");
const mainJs = path.resolve(repoRoot, "apps/api/dist/main.js");

const req = createRequire(path.resolve(repoRoot, "packages/database/package.json"));
const { PostgreSqlContainer } = req("@testcontainers/postgresql");
const { GenericContainer, Wait } = req("testcontainers");
const { Client } = req("pg");

const STARTUP_TIMEOUT_MS = 15000;
const SHUTDOWN_TIMEOUT_MS = 5000;

function postJson(url, data, timeoutMs = 2000) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(data);
    const parsedUrl = new URL(url);
    const postReq = http.request(
      parsedUrl,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(payload),
        },
        timeout: timeoutMs,
      },
      (res) => {
        let responseData = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => {
          responseData += chunk;
        });
        res.on("end", () => {
          resolve({
            statusCode: res.statusCode,
            headers: res.headers,
            body: responseData,
          });
        });
      },
    );

    postReq.on("error", reject);
    postReq.on("timeout", () => {
      postReq.destroy();
      reject(new Error(`HTTP POST request timed out after ${timeoutMs}ms`));
    });

    postReq.write(payload);
    postReq.end();
  });
}

function postForm(url, formParams, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const payload = new URLSearchParams(formParams).toString();
    const parsedUrl = new URL(url);
    const postReq = http.request(
      parsedUrl,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "Content-Length": Buffer.byteLength(payload),
        },
        timeout: timeoutMs,
      },
      (res) => {
        let responseData = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => {
          responseData += chunk;
        });
        res.on("end", () => {
          resolve({
            statusCode: res.statusCode,
            headers: res.headers,
            body: responseData,
          });
        });
      },
    );

    postReq.on("error", reject);
    postReq.on("timeout", () => {
      postReq.destroy();
      reject(new Error(`HTTP POST request timed out after ${timeoutMs}ms`));
    });

    postReq.write(payload);
    postReq.end();
  });
}

function postJsonAuth(url, data, token, timeoutMs = 10000, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(data);
    const parsedUrl = new URL(url);
    const postReq = http.request(
      parsedUrl,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(payload),
          Authorization: `Bearer ${token}`,
          ...extraHeaders,
        },
        timeout: timeoutMs,
      },
      (res) => {
        let responseData = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => {
          responseData += chunk;
        });
        res.on("end", () => {
          resolve({
            statusCode: res.statusCode,
            headers: res.headers,
            body: responseData,
          });
        });
      },
    );

    postReq.on("error", reject);
    postReq.on("timeout", () => {
      postReq.destroy();
      reject(new Error(`HTTP POST request timed out after ${timeoutMs}ms`));
    });

    postReq.write(payload);
    postReq.end();
  });
}

function patchJsonAuth(url, data, token, timeoutMs = 10000, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(data);
    const parsedUrl = new URL(url);
    const patchReq = http.request(
      parsedUrl,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(payload),
          Authorization: `Bearer ${token}`,
          ...extraHeaders,
        },
        timeout: timeoutMs,
      },
      (res) => {
        let responseData = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => {
          responseData += chunk;
        });
        res.on("end", () => {
          resolve({
            statusCode: res.statusCode,
            headers: res.headers,
            body: responseData,
          });
        });
      },
    );

    patchReq.on("error", reject);
    patchReq.on("timeout", () => {
      patchReq.destroy();
      reject(new Error(`HTTP PATCH request timed out after ${timeoutMs}ms`));
    });

    patchReq.write(payload);
    patchReq.end();
  });
}

function fetchJsonAuth(url, token, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    const parsedUrl = new URL(url);
    const req = http.get(
      parsedUrl,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        timeout: timeoutMs,
      },
      (res) => {
        let data = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => {
          data += chunk;
        });
        res.on("end", () => {
          resolve({
            statusCode: res.statusCode,
            headers: res.headers,
            body: data,
          });
        });
      },
    );

    req.on("error", reject);
    req.on("timeout", () => {
      req.destroy();
      reject(new Error(`HTTP request timed out after ${timeoutMs}ms`));
    });
  });
}

function getEphemeralPort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const address = srv.address();
      if (!address || typeof address === "string") {
        reject(new Error("Failed to get port from ephemeral server"));
        return;
      }
      srv.close(() => resolve(address.port));
    });
  });
}

function fetchJson(url, timeoutMs = 2000) {
  return new Promise((resolve, reject) => {
    const req = http.get(url, { timeout: timeoutMs }, (res) => {
      let data = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => {
        data += chunk;
      });
      res.on("end", () => {
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          body: data,
        });
      });
    });

    req.on("error", reject);
    req.on("timeout", () => {
      req.destroy();
      reject(new Error(`HTTP request timed out after ${timeoutMs}ms`));
    });
  });
}

async function waitForServerReady(port, deadlineMs) {
  const startTime = Date.now();
  const url = `http://127.0.0.1:${port}/health/live`;

  while (Date.now() - startTime < deadlineMs) {
    try {
      const res = await fetchJson(url, 1000);
      if (res.statusCode === 200) {
        return res;
      }
    } catch {
      await new Promise((r) => setTimeout(r, 100));
    }
  }

  throw new Error(`Server at ${url} failed to become reachable within ${deadlineMs}ms`);
}

function checkPortFree(port) {
  return new Promise((resolve) => {
    const tester = net.createConnection({ port, host: "127.0.0.1" });
    tester.once("connect", () => {
      tester.destroy();
      resolve(false);
    });
    tester.once("error", () => {
      resolve(true);
    });
  });
}

export async function runHealthyProcessSmoke() {
  console.log("=================================================================");
  console.log("ProcureFlow Compiled Process Smoke Test — Healthy PostgreSQL");
  console.log(`Binary: ${process.execPath}`);
  console.log(`Target: ${mainJs}`);
  console.log("=================================================================");

  if (!fs.existsSync(mainJs)) {
    throw new Error(`Compiled entrypoint not found at: ${mainJs}. Run 'pnpm build' first.`);
  }

  console.log("[smoke-healthy] Starting disposable PostgreSQL 18 container...");
  const container = await new PostgreSqlContainer("postgres:18.6-bookworm")
    .withDatabase("procureflow")
    .withUsername("postgres")
    .withPassword("super_admin_pass_123")
    .start();

  const host = container.getHost();
  const dbPort = container.getPort();
  const adminUri = container.getConnectionUri();

  console.log("[smoke-healthy] Setting up database roles and applying migrations...");
  const adminClient = new Client({ connectionString: adminUri });
  await adminClient.connect();
  try {
    await adminClient.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'procureflow_owner') THEN
          CREATE ROLE procureflow_owner NOLOGIN;
        END IF;
        IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'procureflow_migrator') THEN
          CREATE ROLE procureflow_migrator WITH LOGIN PASSWORD 'migrator_pass_123';
        END IF;
        IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'procureflow_app') THEN
          CREATE ROLE procureflow_app WITH LOGIN PASSWORD 'app_pass_123'
            NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
        END IF;
      END
      $$;

      GRANT procureflow_owner TO procureflow_migrator;
      ALTER SCHEMA public OWNER TO procureflow_owner;

      REVOKE ALL ON SCHEMA public FROM PUBLIC;
      REVOKE CREATE ON SCHEMA public FROM PUBLIC;

      GRANT USAGE, CREATE ON SCHEMA public TO procureflow_owner;
      GRANT USAGE, CREATE ON SCHEMA public TO procureflow_migrator;
      GRANT USAGE ON SCHEMA public TO procureflow_app;

      ALTER DEFAULT PRIVILEGES FOR ROLE procureflow_owner IN SCHEMA public
        GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO procureflow_app;
      ALTER DEFAULT PRIVILEGES FOR ROLE procureflow_owner IN SCHEMA public
        GRANT USAGE, SELECT ON SEQUENCES TO procureflow_app;

      ALTER DEFAULT PRIVILEGES FOR ROLE procureflow_migrator IN SCHEMA public
        GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO procureflow_app;
      ALTER DEFAULT PRIVILEGES FOR ROLE procureflow_migrator IN SCHEMA public
        GRANT USAGE, SELECT ON SEQUENCES TO procureflow_app;
    `);

    const migrationsDir = path.resolve(repoRoot, "packages/database/prisma/migrations");
    const migrationDirs = fs
      .readdirSync(migrationsDir, { withFileTypes: true })
      .filter((dirent) => dirent.isDirectory())
      .map((dirent) => dirent.name)
      .sort();

    for (const dir of migrationDirs) {
      const migrationSqlPath = path.join(migrationsDir, dir, "migration.sql");
      if (fs.existsSync(migrationSqlPath)) {
        const migrationSql = fs.readFileSync(migrationSqlPath, "utf8");
        await adminClient.query(migrationSql);
      }
    }
  } finally {
    await adminClient.end();
  }

  const postgresUri = `postgresql://procureflow_app:app_pass_123@${host}:${dbPort}/procureflow`;
  console.log("[smoke-healthy] PostgreSQL container and schema ready.");

  console.log("[smoke-healthy] Starting local Keycloak container with realm import...");
  const realmPath = path.resolve(repoRoot, "infra/keycloak/realm-procureflow.json");
  let keycloakContainer = null;
  let aliceAccessToken = "";
  let bobAccessToken = "";
  let keycloakPort = 0;

  try {
    keycloakContainer = await new GenericContainer("quay.io/keycloak/keycloak:26.7.4")
      .withEnvironment({
        KEYCLOAK_ADMIN: "admin",
        KEYCLOAK_ADMIN_PASSWORD: "admin",
        KC_HEALTH_ENABLED: "true",
        KC_HTTP_ENABLED: "true",
        KC_HOSTNAME_STRICT: "false",
        KC_PROXY_HEADERS: "xforwarded",
      })
      .withCommand(["start-dev", "--import-realm"])
      .withBindMounts([
        {
          source: realmPath,
          target: "/opt/keycloak/data/import/realm-procureflow.json",
          mode: "ro",
        },
      ])
      .withExposedPorts(8080)
      .withWaitStrategy(
        Wait.forHttp("/realms/procureflow/.well-known/openid-configuration", 8080).forStatusCode(
          200,
        ),
      )
      .withStartupTimeout(240000)
      .start();

    keycloakPort = keycloakContainer.getMappedPort(8080);
    console.log(`[smoke-healthy] Keycloak container ready on port ${keycloakPort}.`);

    // Verify OIDC discovery endpoint is reachable
    const discoveryUrl = `http://127.0.0.1:${keycloakPort}/realms/procureflow/.well-known/openid-configuration`;
    console.log("[smoke-healthy] Verifying Keycloak OIDC discovery endpoint...");
    const discoveryRes = await fetchJson(discoveryUrl, 5000);
    if (discoveryRes.statusCode !== 200) {
      throw new Error(
        `Keycloak OIDC discovery endpoint failed with status ${discoveryRes.statusCode}`,
      );
    }
    console.log("[smoke-healthy] Keycloak OIDC discovery and JWKS are reachable.");

    // Obtain Alice access token from Keycloak
    console.log("[smoke-healthy] Obtaining access token for Alice from Keycloak...");
    const tokenUrl = `http://127.0.0.1:${keycloakPort}/realms/procureflow/protocol/openid-connect/token`;
    const aliceTokenRes = await postForm(tokenUrl, {
      client_id: "procureflow-api",
      grant_type: "password",
      username: "alice",
      password: "alice_dev_pass_123",
    });
    if (aliceTokenRes.statusCode !== 200) {
      throw new Error(
        `Failed to obtain Alice access token from Keycloak: ${aliceTokenRes.statusCode} ${aliceTokenRes.body}`,
      );
    }
    const aliceTokenData = JSON.parse(aliceTokenRes.body);
    aliceAccessToken = aliceTokenData.access_token;
    console.log("[smoke-healthy] Obtained valid access token for Alice from Keycloak.");

    // Obtain Bob access token from Keycloak
    console.log("[smoke-healthy] Obtaining access token for Bob from Keycloak...");
    const bobTokenRes = await postForm(tokenUrl, {
      client_id: "procureflow-api",
      grant_type: "password",
      username: "bob",
      password: "bob_dev_pass_123",
    });
    if (bobTokenRes.statusCode !== 200) {
      throw new Error(
        `Failed to obtain Bob access token from Keycloak: ${bobTokenRes.statusCode} ${bobTokenRes.body}`,
      );
    }
    const bobTokenData = JSON.parse(bobTokenRes.body);
    bobAccessToken = bobTokenData.access_token;
    console.log("[smoke-healthy] Obtained valid access token for Bob from Keycloak.");
  } catch (err) {
    if (keycloakContainer) {
      await keycloakContainer.stop();
    }
    throw err;
  }

  const port = await getEphemeralPort();
  console.log(`[smoke-healthy] Selected ephemeral port: ${port}`);

  let child = null;
  let stdoutData = "";
  let stderrData = "";

  const cleanup = () => {
    if (child && child.exitCode === null && child.signalCode === null) {
      console.log("[smoke-healthy] Cleaning up child process...");
      try {
        child.kill("SIGKILL");
      } catch (err) {
        console.warn("[smoke-healthy] Warning during cleanup:", err);
      }
    }
  };

  process.on("exit", cleanup);

  try {
    console.log("[smoke-healthy] Spawning compiled application process...");
    child = spawn(process.execPath, [mainJs], {
      env: {
        ...process.env,
        PORT: String(port),
        HOST: "127.0.0.1",
        DATABASE_URL: postgresUri,
        OIDC_ISSUER: `http://127.0.0.1:${keycloakPort}/realms/procureflow`,
        OIDC_AUDIENCE: "procureflow-api",
        OIDC_JWKS_URL: `http://127.0.0.1:${keycloakPort}/realms/procureflow/protocol/openid-connect/certs`,
      },
      stdio: ["ignore", "pipe", "pipe"],
    });

    child.stdout.on("data", (chunk) => {
      stdoutData += chunk.toString();
    });
    child.stderr.on("data", (chunk) => {
      stderrData += chunk.toString();
    });

    console.log(`[smoke-healthy] Waiting for server startup (timeout: ${STARTUP_TIMEOUT_MS}ms)...`);
    let liveRes;
    try {
      liveRes = await waitForServerReady(port, STARTUP_TIMEOUT_MS);
    } catch (err) {
      console.error("[smoke-healthy] Server output before failure:\n", stdoutData, stderrData);
      throw err;
    }
    console.log(`[smoke-healthy] GET /health/live status: ${liveRes.statusCode}`);
    if (liveRes.statusCode !== 200) {
      throw new Error(`Expected HTTP 200 for /health/live, received: ${liveRes.statusCode}`);
    }

    const liveBody = JSON.parse(liveRes.body);
    if (liveBody.status !== "ok" || liveBody.service !== "procureflow-api") {
      throw new Error(`Unexpected /health/live body: ${liveRes.body}`);
    }

    console.log("[smoke-healthy] Querying GET /health/ready...");
    const readyRes = await fetchJson(`http://127.0.0.1:${port}/health/ready`, 2000);
    console.log(`[smoke-healthy] GET /health/ready status: ${readyRes.statusCode}`);
    if (readyRes.statusCode !== 200) {
      throw new Error(`Expected HTTP 200 for /health/ready, received: ${readyRes.statusCode}`);
    }

    const readyBody = JSON.parse(readyRes.body);
    if (readyBody.status !== "ok" || readyBody.details?.database?.status !== "up") {
      throw new Error(`Unexpected /health/ready body: ${readyRes.body}`);
    }
    console.log("[smoke-healthy] Response body verified:", JSON.stringify(readyBody));

    console.log("[smoke-healthy] Verifying application runtime identity in PostgreSQL...");
    const verifyClient = new Client({ connectionString: adminUri });
    await verifyClient.connect();
    try {
      const activeAppConns = await verifyClient.query(
        "SELECT usename, client_addr FROM pg_stat_activity WHERE datname = 'procureflow' AND usename = 'procureflow_app';",
      );
      if (activeAppConns.rows.length === 0) {
        throw new Error(
          "Application is not connected as restricted runtime role 'procureflow_app'!",
        );
      }
      console.log(
        `[smoke-healthy] Verified ${activeAppConns.rows.length} active connection(s) using restricted role: procureflow_app`,
      );

      const roleFlags = await verifyClient.query(
        "SELECT rolname, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = 'procureflow_app';",
      );
      const appFlags = roleFlags.rows[0];
      if (!appFlags || appFlags.rolsuper !== false || appFlags.rolbypassrls !== false) {
        throw new Error(
          "Runtime role 'procureflow_app' has unexpected superuser or bypassrls privileges!",
        );
      }
      console.log(
        "[smoke-healthy] Verified runtime role is restricted (NOSUPERUSER, NOBYPASSRLS).",
      );
    } finally {
      await verifyClient.end();
    }

    console.log(
      "[smoke-healthy] Testing POST /v1/organizations without bearer token (must return 401 Unauthorized)...",
    );
    const unauthRes = await postJson(`http://127.0.0.1:${port}/v1/organizations`, {
      name: "Acme Industrial Corp",
      slug: "acme-industrial",
    });
    console.log(
      `[smoke-healthy] POST /v1/organizations unauthenticated status: ${unauthRes.statusCode}`,
    );
    if (unauthRes.statusCode !== 401) {
      throw new Error(
        `Expected HTTP 401 for unauthenticated POST /v1/organizations, received: ${unauthRes.statusCode}, body: ${unauthRes.body}`,
      );
    }
    console.log(
      "[smoke-healthy] Verified unauthenticated POST /v1/organizations correctly rejected with 401.",
    );

    console.log(
      "[smoke-healthy] Testing POST /v1/organizations/:id/suppliers without bearer token (must return 401)...",
    );
    const unauthSupplierRes = await postJson(
      `http://127.0.0.1:${port}/v1/organizations/0191eb5a-3c22-7901-8fb5-03716d123456/suppliers`,
      { code: "acme-industrial", name: "ACME Industrial" },
    );
    console.log(
      `[smoke-healthy] POST /v1/.../suppliers unauthenticated status: ${unauthSupplierRes.statusCode}`,
    );
    if (unauthSupplierRes.statusCode !== 401) {
      throw new Error(
        `Expected HTTP 401 for unauthenticated Supplier POST, received: ${unauthSupplierRes.statusCode}`,
      );
    }
    console.log(
      "[smoke-healthy] Verified unauthenticated POST /v1/.../suppliers correctly rejected with 401.",
    );

    console.log("[smoke-healthy] Creating Organization with Alice's Keycloak token...");
    const createOrgRes = await postJsonAuth(
      `http://127.0.0.1:${port}/v1/organizations`,
      { name: "Acme Industrial Corp", slug: "smoke-acme-corp" },
      aliceAccessToken,
    );
    console.log(
      `[smoke-healthy] POST /v1/organizations authenticated status: ${createOrgRes.statusCode}`,
    );
    if (createOrgRes.statusCode !== 201) {
      throw new Error(
        `Expected HTTP 201 for authenticated POST /v1/organizations, received: ${createOrgRes.statusCode} ${createOrgRes.body}`,
      );
    }
    const createdOrg = JSON.parse(createOrgRes.body);
    const orgId = createdOrg.id;
    console.log(`[smoke-healthy] Authenticated Organization created successfully (id: ${orgId}).`);

    console.log("[smoke-healthy] Alice creating invitation for Bob (bob@example.com)...");
    const createInvRes = await postJsonAuth(
      `http://127.0.0.1:${port}/v1/organizations/${orgId}/invitations`,
      { email: "bob@example.com" },
      aliceAccessToken,
    );
    console.log(
      `[smoke-healthy] POST /v1/organizations/:id/invitations status: ${createInvRes.statusCode}`,
    );
    if (createInvRes.statusCode !== 201) {
      throw new Error(
        `Expected HTTP 201 for invitation creation, received: ${createInvRes.statusCode} ${createInvRes.body}`,
      );
    }
    const invData = JSON.parse(createInvRes.body);
    const bobInvitationToken = invData.token;
    if (!bobInvitationToken || bobInvitationToken.length !== 43) {
      throw new Error("Invalid invitation token returned in response");
    }
    console.log(
      "[smoke-healthy] Verified invitation created successfully with 43-char token (201).",
    );

    console.log("[smoke-healthy] Bob accepting invitation with token...");
    const acceptInvRes = await postJsonAuth(
      `http://127.0.0.1:${port}/v1/organization-invitations/accept`,
      { token: bobInvitationToken },
      bobAccessToken,
    );
    console.log(
      `[smoke-healthy] POST /v1/organization-invitations/accept status: ${acceptInvRes.statusCode}`,
    );
    if (acceptInvRes.statusCode !== 201) {
      throw new Error(
        `Expected HTTP 201 for invitation acceptance, received: ${acceptInvRes.statusCode} ${acceptInvRes.body}`,
      );
    }
    const acceptData = JSON.parse(acceptInvRes.body);
    if (acceptData.role !== "MEMBER" || acceptData.organizationId !== orgId) {
      throw new Error(`Unexpected accept response shape: ${acceptInvRes.body}`);
    }
    console.log("[smoke-healthy] Verified Bob accepted invitation successfully as MEMBER (201).");

    console.log("[smoke-healthy] Alice creating Supplier with Keycloak token...");
    const createSupplierRes = await postJsonAuth(
      `http://127.0.0.1:${port}/v1/organizations/${orgId}/suppliers`,
      { code: "acme-industrial", name: "ACME Industrial" },
      aliceAccessToken,
      10000,
      { "Idempotency-Key": crypto.randomUUID() },
    );
    console.log(
      `[smoke-healthy] POST /v1/organizations/:id/suppliers status: ${createSupplierRes.statusCode}`,
    );
    if (createSupplierRes.statusCode !== 201) {
      throw new Error(
        `Expected HTTP 201 for authenticated Supplier POST, received: ${createSupplierRes.statusCode} ${createSupplierRes.body}`,
      );
    }
    const createdSupplier = JSON.parse(createSupplierRes.body);
    if (createdSupplier.code !== "acme-industrial" || createdSupplier.organizationId !== orgId) {
      throw new Error(`Unexpected created supplier response: ${createSupplierRes.body}`);
    }
    console.log("[smoke-healthy] Alice created Supplier successfully (201).");

    console.log(
      "[smoke-healthy] Querying GET /v1/organizations/:id/suppliers with Bob's (MEMBER) token...",
    );
    const listSuppliersRes = await fetchJsonAuth(
      `http://127.0.0.1:${port}/v1/organizations/${orgId}/suppliers`,
      bobAccessToken,
    );
    console.log(
      `[smoke-healthy] GET /v1/organizations/:id/suppliers status: ${listSuppliersRes.statusCode}`,
    );
    if (listSuppliersRes.statusCode !== 200) {
      throw new Error(
        `Expected HTTP 200 for Bob Supplier GET, received: ${listSuppliersRes.statusCode} ${listSuppliersRes.body}`,
      );
    }
    const listData = JSON.parse(listSuppliersRes.body);
    if (!listData.items || !listData.items.some((item) => item.code === "acme-industrial")) {
      throw new Error(`Supplier GET does not contain created supplier: ${listSuppliersRes.body}`);
    }
    console.log("[smoke-healthy] Bob (MEMBER) listed Suppliers successfully (200).");

    console.log("[smoke-healthy] Bob (MEMBER) creating Supplier (must return 403 Forbidden)...");
    const bobCreateSupplierRes = await postJsonAuth(
      `http://127.0.0.1:${port}/v1/organizations/${orgId}/suppliers`,
      { code: "bob-supplier", name: "Bob Supplier" },
      bobAccessToken,
      10000,
      { "Idempotency-Key": crypto.randomUUID() },
    );
    console.log(
      `[smoke-healthy] Bob Supplier POST status (expecting 403): ${bobCreateSupplierRes.statusCode}`,
    );
    if (bobCreateSupplierRes.statusCode !== 403) {
      throw new Error(
        `Expected HTTP 403 for Bob Supplier creation, received: ${bobCreateSupplierRes.statusCode} ${bobCreateSupplierRes.body}`,
      );
    }
    const bobCreateError = JSON.parse(bobCreateSupplierRes.body);
    if (
      bobCreateError.error !== "Forbidden" ||
      bobCreateError.message !== "Insufficient organization permission."
    ) {
      throw new Error(
        `Unexpected error body for 403 supplier creation: ${bobCreateSupplierRes.body}`,
      );
    }
    console.log("[smoke-healthy] Bob Supplier creation correctly denied with 403 Forbidden.");

    console.log("[smoke-healthy] Bob (MEMBER) creating invitation (must return 403 Forbidden)...");
    const bobCreateInvRes = await postJsonAuth(
      `http://127.0.0.1:${port}/v1/organizations/${orgId}/invitations`,
      { email: "someone-else@example.com" },
      bobAccessToken,
    );
    console.log(
      `[smoke-healthy] Bob invitation POST status (expecting 403): ${bobCreateInvRes.statusCode}`,
    );
    if (bobCreateInvRes.statusCode !== 403) {
      throw new Error(
        `Expected HTTP 403 for Bob invitation creation, received: ${bobCreateInvRes.statusCode} ${bobCreateInvRes.body}`,
      );
    }
    const bobInvError = JSON.parse(bobCreateInvRes.body);
    if (
      bobInvError.error !== "Forbidden" ||
      bobInvError.message !== "Insufficient organization permission."
    ) {
      throw new Error(`Unexpected error body for 403 invitation creation: ${bobCreateInvRes.body}`);
    }
    console.log("[smoke-healthy] Bob invitation creation correctly denied with 403 Forbidden.");

    console.log(
      "[smoke-healthy] Testing duplicate Supplier creation by Alice (must return 409 Conflict)...",
    );
    const duplicateRes = await postJsonAuth(
      `http://127.0.0.1:${port}/v1/organizations/${orgId}/suppliers`,
      { code: "acme-industrial", name: "Duplicate ACME" },
      aliceAccessToken,
      10000,
      { "Idempotency-Key": crypto.randomUUID() },
    );
    console.log(
      `[smoke-healthy] Duplicate Supplier POST status (expecting 409): ${duplicateRes.statusCode}`,
    );
    if (duplicateRes.statusCode !== 409) {
      throw new Error(
        `Expected HTTP 409 for duplicate Supplier, received: ${duplicateRes.statusCode} ${duplicateRes.body}`,
      );
    }
    console.log("[smoke-healthy] Duplicate Supplier correctly rejected with 409 Conflict.");

    console.log("[smoke-healthy] Testing idempotency: create + exact replay + DB verification...");
    // Generate UUIDv4 for idempotency key
    const idempotencyKey1 = crypto.randomUUID();

    const idempCreateRes1 = await postJsonAuth(
      `http://127.0.0.1:${port}/v1/organizations/${orgId}/suppliers`,
      { code: "idem-supplier-1", name: "Idempotent Supplier 1" },
      aliceAccessToken,
      10000,
      { "Idempotency-Key": idempotencyKey1 },
    );
    console.log(
      `[smoke-healthy] First idempotent Supplier POST status: ${idempCreateRes1.statusCode}`,
    );
    if (idempCreateRes1.statusCode !== 201) {
      throw new Error(
        `Expected HTTP 201 for first idempotent POST, received: ${idempCreateRes1.statusCode} ${idempCreateRes1.body}`,
      );
    }
    const idemSupplier1 = JSON.parse(idempCreateRes1.body);
    const idemSupplierId1 = idemSupplier1.id;

    console.log("[smoke-healthy] Replaying exact same request (same key + body)...");
    const idempCreateRes2 = await postJsonAuth(
      `http://127.0.0.1:${port}/v1/organizations/${orgId}/suppliers`,
      { code: "idem-supplier-1", name: "Idempotent Supplier 1" },
      aliceAccessToken,
      10000,
      { "Idempotency-Key": idempotencyKey1 },
    );
    console.log(
      `[smoke-healthy] Replay idempotent Supplier POST status: ${idempCreateRes2.statusCode}`,
    );
    if (idempCreateRes2.statusCode !== 201) {
      throw new Error(
        `Expected HTTP 201 for idempotent replay, received: ${idempCreateRes2.statusCode} ${idempCreateRes2.body}`,
      );
    }
    const idemSupplier2 = JSON.parse(idempCreateRes2.body);

    if (idemSupplier2.id !== idemSupplierId1 || idemSupplier2.code !== "idem-supplier-1") {
      throw new Error(`Replay response does not match original: ${idempCreateRes2.body}`);
    }
    console.log("[smoke-healthy] Idempotent replay returned exact same 201 response.");

    console.log("[smoke-healthy] Verifying database state after idempotency replay...");
    const dbVerifyClient = new Client({ connectionString: adminUri });
    await dbVerifyClient.connect();
    try {
      const supplierCountRes = await dbVerifyClient.query(
        "SELECT COUNT(*) FROM suppliers WHERE organization_id = $1 AND code = $2",
        [orgId, "idem-supplier-1"],
      );
      const supplierCount = parseInt(supplierCountRes.rows[0].count, 10);
      if (supplierCount !== 1) {
        throw new Error(`Expected 1 supplier for idem-supplier-1, found: ${supplierCount}`);
      }
      console.log("[smoke-healthy] Verified exactly 1 supplier row exists (no duplicate).");

      const idemRecordCountRes = await dbVerifyClient.query(
        "SELECT COUNT(*) FROM idempotency_records WHERE operation = $1",
        ["supplier.create.v1"],
      );
      const idemRecordCount = parseInt(idemRecordCountRes.rows[0].count, 10);
      if (idemRecordCount < 1) {
        throw new Error(
          `Expected at least 1 idempotency record for supplier.create.v1, found: ${idemRecordCount}`,
        );
      }
      console.log(
        `[smoke-healthy] Verified idempotency record(s) exist (count: ${idemRecordCount}).`,
      );

      const auditCountRes = await dbVerifyClient.query(
        "SELECT COUNT(*) FROM audit_log_entries WHERE action = $1 AND resource_type = $2 AND resource_id = $3",
        ["supplier.created", "supplier", idemSupplierId1],
      );
      const auditCount = parseInt(auditCountRes.rows[0].count, 10);
      if (auditCount !== 1) {
        throw new Error(
          `Expected exactly 1 audit entry for supplier.created, found: ${auditCount}`,
        );
      }
      console.log("[smoke-healthy] Verified exactly 1 audit log entry (replay did not duplicate).");
    } finally {
      await dbVerifyClient.end();
    }

    // ── Supplier update smoke ──────────────────────────────────────────────
    console.log("[smoke-healthy] Testing supplier update with optimistic concurrency...");

    const patchSupplierUrl = (id) =>
      `http://127.0.0.1:${port}/v1/organizations/${orgId}/suppliers/${id}`;

    // Update supplier name with version 1
    const patchRes1 = await patchJsonAuth(
      patchSupplierUrl(idemSupplierId1),
      { name: "Updated-Idem-1" },
      aliceAccessToken,
      10000,
      { "If-Match": '"1"', "Idempotency-Key": crypto.randomUUID() },
    );
    if (patchRes1.statusCode !== 200) {
      throw new Error(
        `Expected 200 for PATCH supplier name, got ${patchRes1.statusCode}: ${patchRes1.body}`,
      );
    }
    const patched1 = JSON.parse(patchRes1.body);
    if (patched1.name !== "Updated-Idem-1") {
      throw new Error(`Expected name 'Updated-Idem-1', got '${patched1.name}'`);
    }
    if (patched1.version !== 2) {
      throw new Error(`Expected version 2 after update, got ${patched1.version}`);
    }
    console.log("[smoke-healthy] Supplier name updated (version 1→2).");

    // Update supplier code with version 2
    const patchRes2 = await patchJsonAuth(
      patchSupplierUrl(idemSupplierId1),
      { code: "updated" },
      aliceAccessToken,
      10000,
      { "If-Match": '"2"', "Idempotency-Key": crypto.randomUUID() },
    );
    if (patchRes2.statusCode !== 200) {
      throw new Error(
        `Expected 200 for PATCH supplier code, got ${patchRes2.statusCode}: ${patchRes2.body}`,
      );
    }
    const patched2 = JSON.parse(patchRes2.body);
    if (patched2.code !== "updated") {
      throw new Error(`Expected code 'updated', got '${patched2.code}'`);
    }
    if (patched2.name !== "Updated-Idem-1") {
      throw new Error(`Expected name 'Updated-Idem-1', got '${patched2.name}'`);
    }
    if (patched2.version !== 3) {
      throw new Error(`Expected version 3 after second update, got ${patched2.version}`);
    }
    console.log("[smoke-healthy] Supplier code updated (version 2→3).");

    // Idempotent replay: same key + body → 200, identical response
    const replayKey = crypto.randomUUID();
    const patchBody = { name: "Replay-Test" };
    const patchRes3 = await patchJsonAuth(
      patchSupplierUrl(idemSupplierId1),
      patchBody,
      aliceAccessToken,
      10000,
      { "If-Match": '"3"', "Idempotency-Key": replayKey },
    );
    if (patchRes3.statusCode !== 200) {
      throw new Error(
        `Expected 200 for idempotent PATCH, got ${patchRes3.statusCode}: ${patchRes3.body}`,
      );
    }
    const patched3 = JSON.parse(patchRes3.body);
    if (patched3.version !== 4) {
      throw new Error(`Expected version 4 after update, got ${patched3.version}`);
    }
    console.log("[smoke-healthy] Idempotent supplier update (version 3→4).");

    const patchReplayRes = await patchJsonAuth(
      patchSupplierUrl(idemSupplierId1),
      patchBody,
      aliceAccessToken,
      10000,
      { "If-Match": '"3"', "Idempotency-Key": replayKey },
    );
    if (patchReplayRes.statusCode !== 200) {
      throw new Error(
        `Expected 200 for idempotent replay of PATCH, got ${patchReplayRes.statusCode}: ${patchReplayRes.body}`,
      );
    }
    const patchedReplay = JSON.parse(patchReplayRes.body);
    if (patchedReplay.version !== 4) {
      throw new Error(`Replay should still return version 4, got ${patchedReplay.version}`);
    }
    if (patchedReplay.name !== "Replay-Test") {
      throw new Error(`Replay should return name 'Replay-Test', got '${patchedReplay.name}'`);
    }
    console.log("[smoke-healthy] Idempotent replay verified (same version, same response).");

    // Concurrency conflict: stale version → 412
    const conflictRes = await patchJsonAuth(
      patchSupplierUrl(idemSupplierId1),
      { name: "Conflict-Should-Fail" },
      aliceAccessToken,
      10000,
      { "If-Match": '"3"', "Idempotency-Key": crypto.randomUUID() },
    );
    if (conflictRes.statusCode !== 412) {
      throw new Error(
        `Expected 412 for stale version, got ${conflictRes.statusCode}: ${conflictRes.body}`,
      );
    }
    console.log("[smoke-healthy] Concurrency conflict detected (412 on stale version 3→actual 4).");

    // Missing If-Match → 428
    const missingIfMatchRes = await patchJsonAuth(
      patchSupplierUrl(idemSupplierId1),
      { name: "No-If-Match" },
      aliceAccessToken,
      10000,
      { "Idempotency-Key": crypto.randomUUID() },
    );
    if (missingIfMatchRes.statusCode !== 428) {
      throw new Error(
        `Expected 428 for missing If-Match, got ${missingIfMatchRes.statusCode}: ${missingIfMatchRes.body}`,
      );
    }
    console.log("[smoke-healthy] Missing If-Match rejected with 428.");

    // Non-owner (Bob) update → 403
    const bobUpdateRes = await patchJsonAuth(
      patchSupplierUrl(idemSupplierId1),
      { name: "Bob-Should-Fail" },
      bobAccessToken,
      10000,
      { "If-Match": '"4"', "Idempotency-Key": crypto.randomUUID() },
    );
    if (bobUpdateRes.statusCode !== 403) {
      throw new Error(
        `Expected 403 for non-owner update, got ${bobUpdateRes.statusCode}: ${bobUpdateRes.body}`,
      );
    }
    console.log("[smoke-healthy] Cross-member update rejected with 403.");

    console.log("[smoke-healthy] Supplier update smoke complete.");

    console.log("[smoke-healthy] Testing version-neutral health and unversioned routes...");
    const liveHealthRes = await fetchJson(`http://127.0.0.1:${port}/health/live`, 2000);
    if (liveHealthRes.statusCode !== 200) {
      throw new Error(`Expected HTTP 200 for /health/live, received: ${liveHealthRes.statusCode}`);
    }

    const versionedHealthRes = await fetchJson(`http://127.0.0.1:${port}/v1/health/live`, 2000);
    console.log(
      `[smoke-healthy] GET /v1/health/live status (expecting 404): ${versionedHealthRes.statusCode}`,
    );
    if (versionedHealthRes.statusCode !== 404) {
      throw new Error(
        `Expected HTTP 404 for /v1/health/live, received: ${versionedHealthRes.statusCode}`,
      );
    }

    const unversionedOrgRes = await postJson(`http://127.0.0.1:${port}/organizations`, {
      name: "No Version",
      slug: "no-version",
    });
    console.log(
      `[smoke-healthy] POST /organizations status (expecting 404): ${unversionedOrgRes.statusCode}`,
    );
    if (unversionedOrgRes.statusCode !== 404) {
      throw new Error(
        `Expected HTTP 404 for /organizations, received: ${unversionedOrgRes.statusCode}`,
      );
    }

    console.log("[smoke-healthy] Sending SIGTERM to child process...");
    const exitPromise = new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(
          new Error(`Child process failed to exit within ${SHUTDOWN_TIMEOUT_MS}ms after SIGTERM`),
        );
      }, SHUTDOWN_TIMEOUT_MS);

      child.once("exit", (code, signal) => {
        clearTimeout(timer);
        resolve({ code, signal });
      });
    });

    child.kill("SIGTERM");
    const { code, signal } = await exitPromise;
    console.log(
      `[smoke-healthy] Child process exited cleanly (exitCode=${code}, signal=${signal})`,
    );

    const isFree = await checkPortFree(port);
    if (!isFree) {
      throw new Error(`Port ${port} remains in use after child process exit!`);
    }
    console.log(`[smoke-healthy] Confirmed port ${port} is free.`);

    console.log("-----------------------------------------------------------------");
    console.log("[PASS] Healthy PostgreSQL smoke test completed successfully.");
    console.log("=================================================================");
  } catch (err) {
    console.error("[smoke-healthy] Server output on error:\n", stdoutData, stderrData);
    throw err;
  } finally {
    process.removeListener("exit", cleanup);
    cleanup();
    if (keycloakContainer) {
      console.log("[smoke-healthy] Stopping Keycloak container...");
      await keycloakContainer.stop();
    }
    console.log("[smoke-healthy] Stopping PostgreSQL container...");
    await container.stop();
  }
}

export async function runUnavailableProcessSmoke() {
  console.log("\n=================================================================");
  console.log("ProcureFlow Compiled Process Smoke Test — Unavailable PostgreSQL");
  console.log("=================================================================");

  const port = await getEphemeralPort();
  console.log(`[smoke-unavailable] Selected ephemeral port: ${port}`);

  const unavailableUri =
    "postgresql://procureflow_app:super_secret_smoke_password@127.0.0.1:54329/procureflow";

  let child = null;
  let stdoutData = "";
  let stderrData = "";

  const cleanup = () => {
    if (child && child.exitCode === null && child.signalCode === null) {
      console.log("[smoke-unavailable] Cleaning up child process...");
      try {
        child.kill("SIGKILL");
      } catch (err) {
        console.warn("[smoke-unavailable] Warning during cleanup:", err);
      }
    }
  };

  process.on("exit", cleanup);

  try {
    console.log(
      "[smoke-unavailable] Spawning compiled application with unavailable DATABASE_URL...",
    );
    child = spawn(process.execPath, [mainJs], {
      env: {
        ...process.env,
        PORT: String(port),
        HOST: "127.0.0.1",
        DATABASE_URL: unavailableUri,
      },
      stdio: ["ignore", "pipe", "pipe"],
    });

    child.stdout.on("data", (chunk) => {
      stdoutData += chunk.toString();
    });
    child.stderr.on("data", (chunk) => {
      stderrData += chunk.toString();
    });

    console.log(
      `[smoke-unavailable] Waiting for server startup (timeout: ${STARTUP_TIMEOUT_MS}ms)...`,
    );
    let liveRes;
    try {
      liveRes = await waitForServerReady(port, STARTUP_TIMEOUT_MS);
    } catch (err) {
      console.error("[smoke-unavailable] Server output before failure:\n", stdoutData, stderrData);
      throw err;
    }
    console.log(`[smoke-unavailable] GET /health/live status: ${liveRes.statusCode}`);
    if (liveRes.statusCode !== 200) {
      throw new Error(
        `Expected HTTP 200 for /health/live during DB outage, received: ${liveRes.statusCode}`,
      );
    }

    console.log("[smoke-unavailable] Querying GET /health/ready (expecting 503)...");
    const readyRes = await fetchJson(`http://127.0.0.1:${port}/health/ready`, 2000);
    console.log(`[smoke-unavailable] GET /health/ready status: ${readyRes.statusCode}`);
    if (readyRes.statusCode !== 503) {
      throw new Error(`Expected HTTP 503 for /health/ready, received: ${readyRes.statusCode}`);
    }

    const readyBody = JSON.parse(readyRes.body);
    if (readyBody.status !== "error" || readyBody.details?.database?.status !== "down") {
      throw new Error(`Unexpected /health/ready failure body: ${readyRes.body}`);
    }

    // Assert zero credential/host/port/SQL leakage
    const bodyStr = JSON.stringify(readyBody);
    if (
      bodyStr.includes("super_secret_smoke_password") ||
      bodyStr.includes("54329") ||
      bodyStr.includes("procureflow_app") ||
      bodyStr.includes("ECONNREFUSED") ||
      bodyStr.includes("SELECT 1")
    ) {
      throw new Error(`Security leakage detected in /health/ready 503 response: ${bodyStr}`);
    }
    console.log("[smoke-unavailable] Sanitized 503 response verified:", JSON.stringify(readyBody));

    // Confirm process remains running after 503 query
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error("Process prematurely terminated after readiness check failure!");
    }
    console.log("[smoke-unavailable] Confirmed process remains alive and serving liveness.");

    console.log("[smoke-unavailable] Sending SIGTERM to child process...");
    const exitPromise = new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(
          new Error(`Child process failed to exit within ${SHUTDOWN_TIMEOUT_MS}ms after SIGTERM`),
        );
      }, SHUTDOWN_TIMEOUT_MS);

      child.once("exit", (code, signal) => {
        clearTimeout(timer);
        resolve({ code, signal });
      });
    });

    child.kill("SIGTERM");
    const { code, signal } = await exitPromise;
    console.log(`[smoke-unavailable] Child exited cleanly (exitCode=${code}, signal=${signal})`);

    const isFree = await checkPortFree(port);
    if (!isFree) {
      throw new Error(`Port ${port} remains in use after child process exit!`);
    }

    console.log("-----------------------------------------------------------------");
    console.log("[PASS] Unavailable PostgreSQL smoke test completed successfully.");
    console.log("=================================================================");
  } finally {
    process.removeListener("exit", cleanup);
    cleanup();
  }
}

export async function runBootstrapFailureDrill() {
  console.log("\n=================================================================");
  console.log("ProcureFlow Bootstrap Failure Negative Drill");
  console.log("=================================================================");

  const invalidPort = "invalid_port_number";
  console.log(
    `[drill] Testing bootstrap failure with PORT="${invalidPort}" and DATABASE_URL present...`,
  );

  let stdout = "";
  let stderr = "";

  const child = spawn(process.execPath, [mainJs], {
    env: {
      ...process.env,
      PORT: invalidPort,
      HOST: "127.0.0.1",
      DATABASE_URL: "postgresql://procureflow_app:bootstrap_secret_123@127.0.0.1:64320/procureflow",
      SECRET_TEST_TOKEN: "SUPER_SECRET_VALUE_DO_NOT_LEAK",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  child.stdout.on("data", (chunk) => {
    stdout += chunk.toString();
  });
  child.stderr.on("data", (chunk) => {
    stderr += chunk.toString();
  });

  const { code } = await new Promise((resolve) => {
    child.once("exit", (code) => {
      resolve({ code });
    });
  });

  console.log(`[drill] Child exited with code: ${code}`);

  if (code === 0) {
    throw new Error(
      "Bootstrap failure drill failed: process exited with code 0 instead of non-zero!",
    );
  }

  if (!stderr.includes("[procureflow-api] bootstrap failed:")) {
    throw new Error(
      `Stderr did not contain expected bootstrap failure prefix! Stderr was:\n${stderr}`,
    );
  }

  if (
    stderr.includes("SUPER_SECRET_VALUE_DO_NOT_LEAK") ||
    stdout.includes("SUPER_SECRET_VALUE_DO_NOT_LEAK") ||
    stderr.includes("bootstrap_secret_123") ||
    stdout.includes("bootstrap_secret_123")
  ) {
    throw new Error("Security leak: bootstrap failure dumped environment variable secrets!");
  }

  console.log(
    `[drill] Confirmed non-zero exit (${code}) and visible error message without secret leakage.`,
  );
  console.log("-----------------------------------------------------------------");
  console.log("[PASS] Bootstrap failure drill passed.");
  console.log("=================================================================");
}

async function main() {
  try {
    await runHealthyProcessSmoke();
    await runUnavailableProcessSmoke();
    await runBootstrapFailureDrill();
    process.exit(0);
  } catch (err) {
    console.error(`\n[FAIL] ${err.message}`);
    process.exit(1);
  }
}

// Only run main if executed directly via node
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main();
}
