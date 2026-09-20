# Health Check and Readiness Architecture Guide

This guide documents the health check endpoints exposed by the ProcureFlow HTTP API (`@procureflow/api`), their operational semantics, response contracts, and routing policies.

---

## 1. Overview and Probe Separation

ProcureFlow enforces a strict separation between **liveness** and **readiness** probes to ensure operational resilience in distributed environments:

| Probe | Endpoint | Authority | Semantics | Target Infrastructure |
|---|---|---|---|---|
| **Liveness** | `GET /health/live` | Process Event Loop | Process is alive, healthy, and accepting HTTP connections | Container orchestrator liveness probe (restart decision) |
| **Readiness** | `GET /health/ready` | PostgreSQL 18 Availability | Service can execute queries against PostgreSQL via PgBouncer | Ingress / Load Balancer routing probe (traffic decision) |

> **Critical Operational Invariant:** Database outages, maintenance windows, or failover events must **NEVER** fail `GET /health/live`. If liveness checks depend on downstream databases, a transient database failure triggers catastrophic rolling pod restarts across all replicas, destroying observability and preventing recovery.

---

## 2. Endpoint Contracts

### A. Liveness (`GET /health/live`)

- **Method:** `GET`
- **Path:** `/health/live`
- **Dependencies:** None (process-only)
- **Response Code:** Always `200 OK` when the Node.js process is active.

#### Success Response
```http
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8

{
  "status": "ok",
  "service": "procureflow-api"
}
```

---

### B. Readiness (`GET /health/ready`)

- **Method:** `GET`
- **Path:** `/health/ready`
- **Dependencies:** PostgreSQL 18 via `@procureflow/database` (`DatabaseService.ping()`)
- **Query Executed:** `SELECT 1` via Prisma over bounded `@prisma/adapter-pg` pool.

#### 1. Healthy Response (`200 OK`)
When PostgreSQL is reachable and answering queries:

```http
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8

{
  "status": "ok",
  "info": {
    "database": {
      "status": "up"
    }
  },
  "error": {},
  "details": {
    "database": {
      "status": "up"
    }
  }
}
```

#### 2. Unhealthy Response (`503 Service Unavailable`)
When PostgreSQL is unreachable, pool connections fail, or `DATABASE_URL` is misconfigured:

```http
HTTP/1.1 503 Service Unavailable
Content-Type: application/json; charset=utf-8

{
  "status": "error",
  "info": {},
  "error": {
    "database": {
      "status": "down",
      "message": "Database ping failed"
    }
  },
  "details": {
    "database": {
      "status": "down",
      "message": "Database ping failed"
    }
  }
}
```

---

## 3. Strict Redaction Policy

To eliminate security disclosure vectors, health check responses follow a zero-leakage contract:

- **No Credentials:** Passwords, tokens, and authorization parameters are strictly stripped.
- **No Network Coordinates:** Hostnames, IP addresses, and port numbers (e.g., `5432`, `6432`) are never emitted in response payloads.
- **No SQL Statements:** Query strings (`SELECT 1`) are never included in error bodies.
- **No Driver / Engine Details:** Raw PostgreSQL protocol errors (`ECONNREFUSED`, `password authentication failed`, `FATAL`, etc.) and stack traces are suppressed.

---

## 4. Orchestrator Configuration Example

When deploying ProcureFlow under Kubernetes or similar container orchestrators, configure probes accordingly:

```yaml
livenessProbe:
  httpGet:
    path: /health/live
    port: 3000
  initialDelaySeconds: 5
  periodSeconds: 10
  timeoutSeconds: 2
  failureThreshold: 3

readinessProbe:
  httpGet:
    path: /health/ready
    port: 3000
  initialDelaySeconds: 5
  periodSeconds: 5
  timeoutSeconds: 2
  failureThreshold: 2
```
