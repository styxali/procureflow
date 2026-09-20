# PF-06 Scope Boundaries and Known Limitations

This document records the intentional boundaries, non-goals, and operational limits of the PF-06 implementation.

---

## 1. Scope Boundaries and Non-Goals

1. **No Business Repositories or Domain Logic:**
   - PF-06 connects the NestJS application lifecycle to the database client and exposes `/health/ready`.
   - Domain services, procurement entities, repositories, and business endpoints are explicitly excluded and deferred to subsequent workflow slices.
2. **No Authentication or Tenancy Enforcement:**
   - Health endpoints remain unauthenticated public probes suitable for container orchestrators.
   - Row-Level Security (RLS) policies, session contexts, and user authorization are not introduced in this slice.
3. **No Secondary Infrastructure:**
   - Redis caching and RabbitMQ messaging boundaries are not implemented.
4. **No Schema or Migration Modifications:**
   - The PostgreSQL schema defined in PF-05 (`Organization`) and the migration history (`20260919000000_init_organizations`) are consumed unchanged.
   - Zero migration files or database schema changes were added.

---

## 2. Infrastructure & Environment Boundaries

1. **Local vs. Hosted CI Authority:**
   - All repository-owned quality gates (`pnpm repo:check`, `pnpm format:check`, `pnpm ci:quick`, `pnpm ci:deep`, `pnpm check`) pass locally.
   - In accordance with repository governance, GitHub Actions hosted runs are triggered exclusively by the repository maintainer (@styxali). Hosted CI success is not claimed until remote run completion.
2. **Act Simulation:**
   - Local `act:full` evaluates the GitHub Actions runner DAG and container lifecycle. When running in environments with nested virtualization limits, local Testcontainers execution remains the authoritative integration proof.
