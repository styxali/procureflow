#!/usr/bin/env node
import { spawn } from "node:child_process";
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

const STARTUP_TIMEOUT_MS = 15000;
const SHUTDOWN_TIMEOUT_MS = 5000;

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
    .withUsername("procureflow_app")
    .withPassword("smoke_healthy_pass_123")
    .start();

  const postgresUri = container.getConnectionUri();
  console.log("[smoke-healthy] PostgreSQL container ready.");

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
  } finally {
    process.removeListener("exit", cleanup);
    cleanup();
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
