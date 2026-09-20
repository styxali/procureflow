# PF-06 Negative Failure Drill & Reliability Record

This document records the negative drills and resilience tests executed against the compiled NestJS application and database integration boundary.

---

## 1. Drill A: PostgreSQL Outage & Liveness Independence

**Scenario:** The compiled application boots with a `DATABASE_URL` pointing to an unreachable PostgreSQL port (`127.0.0.1:54329`).

**Observed Execution:**
```
[smoke-unavailable] Spawning compiled application with unavailable DATABASE_URL...
[smoke-unavailable] Waiting for server startup (timeout: 15000ms)...
[smoke-unavailable] GET /health/live status: 200
[smoke-unavailable] Querying GET /health/ready (expecting 503)...
[smoke-unavailable] GET /health/ready status: 503
[smoke-unavailable] Sanitized 503 response verified: {"status":"error","info":{},"error":{"database":{"status":"down","message":"Database ping failed"}},"details":{"database":{"status":"down","message":"Database ping failed"}}}
[smoke-unavailable] Confirmed process remains alive and serving liveness.
[smoke-unavailable] Sending SIGTERM to child process...
[smoke-unavailable] Child exited cleanly (exitCode=null, signal=SIGTERM)
```

**Verification Results:**
- **Process Liveness:** `GET /health/live` returned `200 OK`. The process remained alive and serving traffic.
- **Readiness Outage:** `GET /health/ready` returned `503 Service Unavailable`.
- **Zero Information Leakage:** The response body contained no port numbers, usernames, passwords, hostnames, SQL queries, or stack traces.
- **Process Stability:** The server process did not terminate or crash after handling failed readiness queries.

---

## 2. Drill B: Missing Database Configuration

**Scenario:** The application boots in an environment where `DATABASE_URL` is completely absent (`DATABASE_CONFIG = null`).

**Observed Execution:**
```
PASS @procureflow/api test/database-readiness.e2e-spec.ts
  Missing Database Configuration Path
    ✓ GET /health/ready returns HTTP 503 when DATABASE_URL is unconfigured (6 ms)
    ✓ GET /health/live returns HTTP 200 even when database is not configured (5 ms)
```

**Verification Results:**
- Application boots without fatal crash.
- `GET /health/live` returns `200 OK`.
- `GET /health/ready` returns `503 Service Unavailable` with sanitized status `down`.

---

## 3. Drill C: Invalid Bootstrap Configuration Drill

**Scenario:** The compiled application is launched with invalid listen port configuration (`PORT="invalid_port_number"`) and a secret environment token (`SECRET_TEST_TOKEN="SUPER_SECRET_VALUE_DO_NOT_LEAK"`) while `DATABASE_URL` is present.

**Observed Execution:**
```
[drill] Testing bootstrap failure with PORT="invalid_port_number" and DATABASE_URL present...
[drill] Child exited with code: 1
[drill] Confirmed non-zero exit (1) and visible error message without secret leakage.
```

**Verification Results:**
- Exit code was strictly non-zero (`1`).
- Error message was visible: `[procureflow-api] bootstrap failed: Invalid PORT configuration: "invalid_port_number"`.
- `DATABASE_URL` presence did not mask or hide bootstrap configuration failure.
- Zero secret values or passwords appeared in stdout or stderr.

---

## 4. Drill D: SIGTERM Graceful Shutdown Drill

**Scenario:** A running compiled application process with an active PostgreSQL connection receives a `SIGTERM` signal.

**Observed Execution:**
```
[smoke-healthy] Sending SIGTERM to child process...
[smoke-healthy] Child process exited cleanly (exitCode=null, signal=SIGTERM)
[smoke-healthy] Confirmed port 59919 is free.
```

**Verification Results:**
- Process exited cleanly within the 5000ms shutdown timeout.
- The listening port was confirmed free immediately following process exit.
- `DatabaseService.onApplicationShutdown()` disconnected Prisma and closed the pool without hanging.
