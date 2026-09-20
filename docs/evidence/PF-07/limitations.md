# PF-07 Limitations and Future Work

This document outlines the explicit architectural and functional boundaries of the PF-07 Organization Creation vertical slice.

---

## 1. Functional Scope Limitations

1. **Creation Only (Single Endpoint):**
   - PF-07 implements `POST /v1/organizations`.
   - Read operations (`GET /v1/organizations/:id`, `GET /v1/organizations`), updates (`PATCH /v1/organizations/:id`), and deletions (`DELETE /v1/organizations/:id`) are intentionally excluded to keep the vertical slice minimal and verifiable.
   - Organization listing and detail retrieval will be implemented in subsequent issues.

2. **No Authentication or Authorization:**
   - The `POST /v1/organizations` endpoint is currently public and unauthenticated.
   - User identity, session tokens, JWTs, and Role-Based Access Control (RBAC) are deferred to dedicated identity and access management milestones.

3. **No Tenant Membership Association:**
   - Creating an organization does not currently associate a founding user or owner entity.
   - User-to-organization membership mappings will be established when the User identity domain is introduced.

---

## 2. Infrastructure and Persistence Limitations

1. **Row-Level Security (RLS):**
   - The `organizations` table does not yet have PostgreSQL Row-Level Security policies attached.
   - Future domain tables containing tenant-scoped data will enforce RLS based on tenant context.

2. **No Outbox or Messaging Integration:**
   - Organization creation does not emit asynchronous domain events to RabbitMQ or write to a transactional outbox table.
   - Event-driven architecture components will be introduced when cross-service communication is required.

3. **Single Read/Write Database Connection:**
   - All persistence operations connect to the primary PostgreSQL instance via the single configured `DATABASE_CLIENT`.
   - Read/write replica splitting and secondary read pools are not yet implemented.

4. **No Rate Limiting:**
   - The endpoint does not currently apply rate limiting or IP-based throttling.
   - Anti-abuse controls will be added in API gateway and operational infrastructure layers.
