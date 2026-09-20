# PF-05 Limitations & Boundary Decisions

This document formally records the intentional architectural and operational boundaries of PF-05.

---

## 1. Scope Invariants & Deferred Capabilities

1. **No API Database Integration:**
   - `@procureflow/database` is deliberately not imported into `@procureflow/api`.
   - No NestJS database provider, repository, or entity service exists in this milestone.
   - Database integration into API request lifecycles is deferred to PF-06.

2. **No Readiness Endpoint:**
   - `GET /health/ready` remains intentionally absent (returns HTTP 404).
   - Readiness probes will be introduced when the API consumes the database in PF-06.

3. **No Multi-Tenancy or RLS:**
   - Row-Level Security (RLS), tenant context propagation, and fail-closed tenant isolation are deferred to dedicated tenancy milestones.
   - In PF-05, `procureflow_app` does NOT possess `BYPASSRLS`.

4. **No Asynchronous Messaging or Distributed Cache:**
   - RabbitMQ, Redis, BullMQ, and event buses remain completely absent from the architecture.

5. **No Cloud Deployment / Azure Database for PostgreSQL:**
   - Database infrastructure is verified developer-locally via Docker Compose and hermetically via Testcontainers.
   - Azure PostgreSQL provisioning, VNet integration, and production TLS policies are deferred to future platform slices.

6. **No High Availability (HA) or Backup Drills:**
   - Streaming replication, read pools, automatic failover, and Point-in-Time Recovery (PITR) restore drills are not proven in this slice.
   - Durability baseline (`fsync = on`, `full_page_writes = on`) is established and verified, but operational recovery drills remain future scope.

---

## 2. Testing & Emulation Boundaries

1. **Local `act` vs. Hosted GitHub Actions:**
   - `act` executes in a local Docker container simulating GitHub Actions.
   - Because Testcontainers spins up Docker sibling containers, running Docker-in-Docker within `act` requires Docker socket forwarding (`/var/run/docker.sock`).
   - Official, authoritative validation of deep Testcontainers suites occurs on GitHub-hosted `ubuntu-24.04` runners during manual dispatch or post-merge `main` runs.

2. **Compose vs. Testcontainers State Isolation:**
   - Automated integration tests execute exclusively against ephemeral containers provisioned by `@testcontainers/postgresql`.
   - Tests never depend on or mutate developer-local Docker Compose databases.
