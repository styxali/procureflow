#!/usr/bin/env node
import { spawn } from "node:child_process";
import http from "node:http";
import net from "node:net";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../..");
const mainJs = path.resolve(repoRoot, "apps/api/dist/main.js");

const STARTUP_TIMEOUT_MS = 10000;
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
      return res;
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

export async function runProcessSmoke() {
  console.log("=================================================================");
  console.log("ProcureFlow Compiled Process Smoke Test");
  console.log(`Binary: ${process.execPath}`);
  console.log(`Target: ${mainJs}`);
  console.log("=================================================================");

  if (!fs.existsSync(mainJs)) {
    throw new Error(`Compiled entrypoint not found at: ${mainJs}. Run 'pnpm build' first.`);
  }

  const port = await getEphemeralPort();
  console.log(`[smoke] Selected ephemeral port: ${port}`);

  let child = null;
  let stdoutData = "";
  let stderrData = "";

  const cleanup = () => {
    if (child && child.exitCode === null && child.signalCode === null) {
      console.log("[smoke] Cleaning up child process...");
      try {
        child.kill("SIGKILL");
      } catch (err) {
        console.warn("[smoke] Warning during cleanup:", err);
      }
    }
  };

  process.on("exit", cleanup);
  process.on("SIGINT", cleanup);
  process.on("SIGTERM", cleanup);

  try {
    console.log("[smoke] Spawning compiled application process...");
    child = spawn(process.execPath, [mainJs], {
      env: {
        ...process.env,
        PORT: String(port),
        HOST: "127.0.0.1",
      },
      stdio: ["ignore", "pipe", "pipe"],
    });

    child.stdout.on("data", (chunk) => {
      stdoutData += chunk.toString();
    });

    child.stderr.on("data", (chunk) => {
      stderrData += chunk.toString();
    });

    console.log(`[smoke] Waiting for server startup (timeout: ${STARTUP_TIMEOUT_MS}ms)...`);
    let response;
    try {
      response = await waitForServerReady(port, STARTUP_TIMEOUT_MS);
    } catch (err) {
      console.error("[smoke] Server output before failure:\n", stdoutData, stderrData);
      throw err;
    }
    console.log(`[smoke] Received HTTP response with status: ${response.statusCode}`);

    if (response.statusCode !== 200) {
      throw new Error(`Expected HTTP 200, received: ${response.statusCode}`);
    }

    const contentType = response.headers["content-type"] || "";
    if (!contentType.includes("application/json")) {
      throw new Error(`Expected application/json content-type, received: "${contentType}"`);
    }

    let parsedBody;
    try {
      parsedBody = JSON.parse(response.body);
    } catch {
      throw new Error(`Failed to parse response body as JSON: ${response.body}`);
    }

    const expectedBody = {
      status: "ok",
      service: "procureflow-api",
    };

    if (JSON.stringify(parsedBody) !== JSON.stringify(expectedBody)) {
      throw new Error(
        `Body mismatch! Expected: ${JSON.stringify(expectedBody)}, Got: ${JSON.stringify(parsedBody)}`,
      );
    }
    console.log("[smoke] Response body verified:", JSON.stringify(parsedBody));

    console.log("[smoke] Sending SIGTERM to child process...");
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
    console.log(`[smoke] Child process exited cleanly (exitCode=${code}, signal=${signal})`);

    const isFree = await checkPortFree(port);
    if (!isFree) {
      throw new Error(`Port ${port} remains in use after child process exit!`);
    }
    console.log(`[smoke] Confirmed port ${port} is free. No dangling listener.`);

    console.log("-----------------------------------------------------------------");
    console.log("[PASS] Compiled process smoke test completed successfully.");
    console.log("=================================================================");
  } finally {
    cleanup();
  }
}

export async function runBootstrapFailureDrill() {
  console.log("\n=================================================================");
  console.log("ProcureFlow Bootstrap Failure Negative Drill");
  console.log("=================================================================");

  const invalidPort = "invalid_port_number";
  console.log(`[drill] Testing bootstrap failure with PORT="${invalidPort}"...`);

  let stdout = "";
  let stderr = "";

  const child = spawn(process.execPath, [mainJs], {
    env: {
      ...process.env,
      PORT: invalidPort,
      HOST: "127.0.0.1",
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
    stdout.includes("SUPER_SECRET_VALUE_DO_NOT_LEAK")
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
    await runProcessSmoke();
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
