# Runbook: Database Readiness Diagnostic and Incident Resolution

This runbook guides on-call engineers in diagnosing and resolving `503 Service Unavailable` responses from `GET /health/ready`.

---

## 1. Incident Symptoms

- Alert: `APIReadinessDegraded` or `TargetReadinessUnhealthy` firing.
- Ingress/Load balancer stops routing traffic to one or more API pods.
- HTTP clients observe:
  - `GET /health/live` returns `200 OK` (process is alive).
  - `GET /health/ready` returns `503 Service Unavailable` with `details.database.status: "down"`.

---

## 2. Immediate Triage (First 5 Minutes)

### Step 1: Verify Process Liveness
Verify that the pod is not crashing or out of memory:
```bash
curl -i http://127.0.0.1:3000/health/live
```
- If this returns 200, the application event loop is healthy. **Do not restart the pod**.

### Step 2: Query Readiness Endpoint
Check the exact sanitized response:
```bash
curl -i http://127.0.0.1:3000/health/ready
```
Expected 503 format:
```json
{
  "status": "error",
  "details": {
    "database": {
      "status": "down",
      "message": "Database ping failed"
    }
  }
}
```

---

## 3. Root Cause Investigation

### Check A: Database Container / Process Health
In local/staging environments with Docker Compose:
```bash
docker compose ps
docker compose logs pgbouncer --tail 50
docker compose logs postgres --tail 50
```
- Ensure both `procureflow-postgres` and `procureflow-pgbouncer` are in `healthy` status.

### Check B: Connection Pool & PgBouncer Status
Run operational diagnostic scripts to verify connection counts:
```bash
pnpm run db:connections
pnpm run db:pool:status
```
- Verify `active_clients` vs `max_client_conn` in PgBouncer.
- If PgBouncer reports `cl_active` equal to `max_client_conn`, client connections are saturated. Check for unreleased connections or client pool leaks.

### Check C: Connection Budget Verification
Ensure the runtime pool configuration does not exceed configured PgBouncer admission limits:
```bash
pnpm run db:budget:check
```
- Invariant: `application_instances * application_pool_max < max_client_conn`.

### Check D: Configuration and Credentials
Verify `DATABASE_URL` is set in the runtime environment:
```bash
echo $DATABASE_URL
```
- Ensure the connection URL targets the PgBouncer port (default `64320` or `6432`) rather than an invalid host/port.
- Note: Never dump or log raw database passwords in ticketing systems or public chat channels.

---

## 4. Recovery Actions

1. **If PgBouncer is Down:**
   Restart the PgBouncer container or service. Once PgBouncer accepts connections, `GET /health/ready` will automatically recover to `200 OK` on the next probe interval without restarting API pods.
2. **If PostgreSQL is in Failover / Recovery:**
   Allow replica promotion to complete. When the primary is writable, readiness probes will pass.
3. **If Connection Pool is Saturated:**
   Identify whether any long-running transactions are holding connections open (`SELECT * FROM pg_stat_activity WHERE state != 'idle';`). Terminate rogue idle transactions if necessary.

---

## 5. Verification Checklist

- [ ] `curl -i http://127.0.0.1:3000/health/ready` returns `200 OK`.
- [ ] `curl -i http://127.0.0.1:3000/health/live` returns `200 OK`.
- [ ] Load balancer resumes routing traffic to the instance.
- [ ] Application logs confirm zero connection failure errors.
