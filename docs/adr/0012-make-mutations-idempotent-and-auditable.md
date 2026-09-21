# ADR 0012: Implement Idempotency and Audit Infrastructure

**Status:** Accepted
**Date:** 2026-09-24
**Decision Owner:** Ali (@styxali)

---

## Context

As ProcureFlow expands multi-tenant supplier management, the system requires robust guarantees against duplicate business mutations caused by network retries, client bugs, or concurrent identical requests. Additionally, compliance and operational visibility demand a complete, immutable audit trail of all business-critical mutations.

Prior milestones established:
1. **PF-08:** PostgreSQL 18 RLS with dual-pool architecture and restricted `procureflow_app` role.
2. **PF-09:** OIDC authentication resolving external tokens into internal `User` records.
3. **PF-10:** Authenticated Supplier APIs with tenant resolution and anti-enumeration boundaries.
4. **PF-11:** Organization authorization with explicit permission checking and opaque invitation lifecycle.

In PF-12, ProcureFlow introduces **idempotency-guarded supplier creation** and **durable audit logging** to ensure:
- **Exactly-once execution semantics:** Identical requests with the same idempotency key return cached responses without executing duplicate business logic.
- **Atomic commit/rollback:** Failed business writes (e.g., supplier code conflicts) roll back both the supplier insert and the idempotency claim, preventing poisoned keys.
- **Immutable audit evidence:** All successful supplier creations are recorded in an append-only audit log that survives key expiry and reclaim cycles.
- **24-hour replay window:** Clients can safely retry requests within 24 hours using the same key; expired keys are reclaimed without destroying historical audit records.
- **Cross-organization isolation:** Idempotency keys are scoped per `(organization, actor, operation)`, allowing the same key to be used independently in different organizations.

Without idempotency, a client experiencing network timeouts or HTTP 500 errors cannot distinguish between "request never arrived" and "request succeeded but response was lost." Naive retries risk creating duplicate suppliers, violating business uniqueness constraints, and corrupting audit trails.

---

## Decision

### 1. Idempotency Key Requirements
- **Client-Supplied UUIDv4 Header:** All mutating requests (e.g., `POST /v1/organizations/:organizationId/suppliers`) **require** a mandatory `Idempotency-Key` header containing a valid UUIDv4.
- **Fast Controller Validation:** The controller validates the header before executing authorization or business logic:
  - **Missing or empty:** HTTP 400 "Idempotency-Key header is required."
  - **Malformed or non-v4:** HTTP 400 "Idempotency-Key header must be a valid UUIDv4."
  - Regex: `/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i`
- **Never Persisted in Plaintext:** The idempotency key itself is never stored in the database. Only its SHA-256 hash (`keyHash = sha256(idempotencyKey)`) is persisted in `idempotency_records.key_hash`.

### 2. Request Fingerprinting
To detect payload mismatches when the same idempotency key is reused with different request bodies:
- **Normalized SHA-256 Digest:** The request payload is normalized into a deterministic JSON string with alphabetically sorted keys: `{ code, name, organizationId }`.
- **Fingerprint Computation:** `requestFingerprint = sha256(JSON.stringify(normalized))`.
- **Conflict Detection:** If a COMPLETED record exists with the same `key_hash` but different `request_fingerprint`, the system returns HTTP 409 "Idempotency key was already used for a different request."

### 3. Idempotency Record Lifecycle
**Schema:**
```sql
CREATE TABLE "idempotency_records" (
  "id"                   UUID           NOT NULL DEFAULT uuidv7(),
  "organization_id"      UUID           NOT NULL,
  "actor_user_id"        UUID           NOT NULL,
  "operation"            VARCHAR(100)   NOT NULL,  -- e.g., "supplier.create.v1"
  "key_hash"             CHAR(64)       NOT NULL,
  "request_fingerprint"  CHAR(64)       NOT NULL,
  "status"               VARCHAR(20)    NOT NULL DEFAULT 'IN_PROGRESS',
  "response_status_code" SMALLINT,
  "response_body"        JSONB,
  "completed_at"         TIMESTAMPTZ(6),
  "expires_at"           TIMESTAMPTZ(6) NOT NULL,
  "created_at"           TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"           TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "idempotency_records_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "idempotency_records_status_check" CHECK ("status" IN ('IN_PROGRESS', 'COMPLETED'))
);

CREATE UNIQUE INDEX "idempotency_records_scope_key"
  ON "idempotency_records" ("organization_id", "actor_user_id", "operation", "key_hash");
```

**State Transitions:**
1. **IN_PROGRESS (Claim Acquisition):** `INSERT ... ON CONFLICT DO NOTHING` atomically claims the key.
2. **COMPLETED (Success):** After successful business logic, the record is updated with `status = 'COMPLETED'`, `response_status_code`, `response_body`, and `completed_at = NOW()`.
3. **Rollback (Failure):** If the business write fails (e.g., supplier code conflict), the entire transaction (including the IN_PROGRESS claim) rolls back, leaving no poisoned key.
4. **Expiry & Reclaim (24-Hour Window):** Records expire 24 hours after creation. Expired keys can be reclaimed: the row is updated to IN_PROGRESS with a new `request_fingerprint` and `expires_at`, and business logic re-executes.

### 4. Race-Free Execution Flow (IdempotencyService)
**Algorithm:**
```
1. INSERT INTO idempotency_records (...) ON CONFLICT (scope) DO NOTHING
   → inserted = 1 (we claimed) or inserted = 0 (pre-existing)

2. SELECT ... WHERE scope = $scope FOR UPDATE
   → Locks the row for exclusive access within transaction

3. IF inserted = 1 THEN
     → We just claimed the key (new request)
     → Execute business action(idempotencyRecordId)
     → UPDATE status = 'COMPLETED', response_status_code, response_body, completed_at
     → RETURN { replay: false, statusCode, body }

4. ELSE (record existed before our insert):
     a. IF expires_at < NOW() THEN
          → Key expired; reclaim it
          → UPDATE status = 'IN_PROGRESS', request_fingerprint, expires_at = NOW() + 24h
          → Execute business action(idempotencyRecordId)
          → UPDATE status = 'COMPLETED', ...
          → RETURN { replay: false, statusCode, body }

     b. ELSE IF status = 'COMPLETED' THEN
          → Active completed record
          → IF request_fingerprint matches THEN
               → RETURN { replay: true, statusCode: cached, body: cached }
          → ELSE
               → THROW IdempotencyKeyConflictError → HTTP 409

     c. ELSE (status = 'IN_PROGRESS' from committed transaction)
          → Integrity conflict: another transaction is still holding the lock or committed IN_PROGRESS
          → THROW Error (fail closed)
```

**Concurrency Guarantee:**
- Two concurrent requests with the same key serialize on the `FOR UPDATE` lock.
- The winner executes business logic once; the loser receives the cached response.
- Both return HTTP 201 with identical response bodies and the same `Supplier.id`.

### 5. Audit Log Integration
**Schema:**
```sql
CREATE TABLE "audit_log_entries" (
  "id"                     UUID           NOT NULL DEFAULT uuidv7(),
  "organization_id"        UUID           NOT NULL,
  "actor_user_id"          UUID           NOT NULL,
  "action"                 VARCHAR(100)   NOT NULL,  -- e.g., "supplier.created"
  "resource_type"          VARCHAR(100)   NOT NULL,  -- e.g., "supplier"
  "resource_id"            UUID           NOT NULL,
  "metadata"               JSONB          NOT NULL DEFAULT '{}',
  "idempotency_record_id"  UUID,
  "created_at"             TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "audit_log_entries_pkey" PRIMARY KEY ("id")
);
```

**Append-Only Semantics:**
- `procureflow_app` is granted **SELECT, INSERT** only (no UPDATE, no DELETE).
- Audit entries are created **inside the same transaction** as the business mutation and idempotency claim.
- Each audit entry references the `idempotency_record_id`, linking the mutation to its idempotency context.
- **Immutability:** Even when an idempotency key expires and is reclaimed, the original audit entry remains unchanged in the database, preserving a complete historical record.

**Audit on Replay:**
- When an idempotent replay occurs (COMPLETED record with matching fingerprint), **no new audit entry** is created.
- The controller returns the cached response, and the original audit entry remains the sole record of the mutation.

### 6. Row-Level Security (RLS) Enforcement
**Idempotency Records:**
- RLS policies restrict visibility to `(organization_id, actor_user_id)` matching the current transaction-local settings.
- SELECT, INSERT, UPDATE policies enforce: `organization_id = app.current_organization_id AND actor_user_id = app.current_user_id`.
- Idempotency keys are **actor-scoped**: Alice and Bob in the same organization can use the same idempotency key independently.

**Audit Log Entries:**
- SELECT policy: Any organization member can read audit logs for their organization.
- INSERT policy: Only the current actor can append audit entries for themselves.
- No UPDATE or DELETE policies: append-only enforcement via privilege restriction.

### 7. Error Response Mapping
| Scenario | HTTP Status | Response Body |
| :--- | :---: | :--- |
| Missing Idempotency-Key | 400 | `"Idempotency-Key header is required."` |
| Malformed/non-v4 key | 400 | `"Idempotency-Key header must be a valid UUIDv4."` |
| Same key + different payload | 409 | `"Idempotency key was already used for a different request."` |
| Supplier code conflict | 409 | `"Supplier code already exists."` |
| Insufficient permission | 403 | `"Insufficient organization permission."` |
| Organization not found | 404 | `"Organization not found."` |

### 8. Cross-Organization Isolation
Idempotency scoping is per `(organization_id, actor_user_id, operation, key_hash)`. The same UUIDv4 key can be used independently:
- Alice in Org A and Bob in Org B can use the same key without conflict.
- Alice in Org A can use the same key for two different operations (e.g., `supplier.create.v1` vs. `purchase-order.create.v1`) without conflict.

### 9. 24-Hour Replay Window & Expired Key Reclaim
- Keys are created with `expires_at = CURRENT_TIMESTAMP + INTERVAL '24 hours'`.
- Within 24 hours, identical requests replay cached responses.
- After 24 hours, the key is considered expired: the next request with the same key updates the record (status → IN_PROGRESS, new fingerprint, new expires_at) and re-executes business logic.
- **Historical audit entries are never deleted or modified** during key reclaim.

### 10. Authorization Still Runs on Replay
Even during an idempotent replay:
- The system resolves the authenticated principal.
- The system verifies `OrganizationMembership` and checks the required permission.
- If authorization fails (e.g., MEMBER attempting to replay an OWNER's successful creation), the request returns HTTP 403 Forbidden.
- Idempotency does not bypass authorization checks.

---

## Consequences

### Positive
- **Exactly-once semantics:** Clients can safely retry mutating requests within 24 hours without risk of duplicate business mutations.
- **Atomic rollback:** Failed business writes roll back idempotency claims, preventing poisoned keys.
- **Immutable audit trail:** Append-only audit logs provide a complete, tamper-evident history of all supplier creations, preserved across key expiry and reclaim cycles.
- **Concurrent request safety:** Race-free `INSERT ... ON CONFLICT DO NOTHING` + `SELECT ... FOR UPDATE` ensures single execution even under high concurrency.
- **Cross-organization isolation:** Scoped idempotency keys prevent cross-tenant interference.
- **No plaintext key persistence:** SHA-256 hashing protects against database compromise or accidental logging of sensitive client-generated keys.

### Negative
- **Client responsibility:** Clients must generate and persist idempotency keys themselves; the server does not generate keys on behalf of clients.
- **24-hour limit:** Clients cannot replay requests older than 24 hours using the same key without risking re-execution.
- **Storage overhead:** Each mutating request creates one idempotency record and one audit entry (both with UUIDv7 primary keys and indexed foreign keys).

### Neutral
- **Operation-specific:** Idempotency infrastructure is implemented exclusively for `supplier.create.v1` in PF-12. Future operations (purchase orders, invoices, etc.) will require similar integration.
- **No distributed locks:** The solution relies entirely on PostgreSQL row-level locks and ACID transaction isolation, avoiding external dependencies (Redis, etcd, DynamoDB).

---

## Alternatives Considered

### Alternative 1: Client-Side Deduplication Only
**Description:** Clients generate idempotency keys and track request/response pairs locally without server-side enforcement.

**Rejected Because:**
- Requires all clients to implement complex retry logic correctly.
- Offers no protection against concurrent requests from multiple client instances (e.g., browser tabs, mobile apps, microservices).
- Provides no audit trail or server-side replay capability.

### Alternative 2: External Idempotency Service (Redis, DynamoDB)
**Description:** Offload idempotency state to an external distributed cache or key-value store.

**Rejected Because:**
- Introduces operational complexity (additional service, network calls, failure modes).
- Requires distributed transaction coordination between PostgreSQL and external service or accepts eventual consistency.
- Complicates audit trail persistence (separate writes to PostgreSQL and external store).
- ProcureFlow's existing PostgreSQL RLS and ACID guarantees are sufficient for the current scale and complexity.

### Alternative 3: Idempotency Without Fingerprinting
**Description:** Store only `key_hash` and `response_body`; skip `request_fingerprint` validation.

**Rejected Because:**
- Allows silent acceptance of payload mismatches: clients could accidentally reuse a key with different data and receive an inappropriate cached response.
- Violates fail-fast principle: clients deserve immediate feedback when they misuse a key.

### Alternative 4: Append-Only Idempotency Records (No Expiry/Reclaim)
**Description:** Never expire or delete idempotency records; enforce global uniqueness per key forever.

**Rejected Because:**
- Unbounded table growth: every idempotency key consumes a row forever.
- Prevents legitimate key reuse after reasonable time windows (e.g., 30 days).
- Complicates key generation: clients must generate globally unique keys across all time, not just per-request.

---

## References

- **PF-08 ADR:** [0008-enforce-tenant-isolation-with-postgresql-rls.md](./0008-enforce-tenant-isolation-with-postgresql-rls.md)
- **PF-09 ADR:** [0009-use-oidc-identities-and-internal-memberships.md](./0009-use-oidc-identities-and-internal-memberships.md)
- **PF-11 ADR:** [0011-authorize-organization-actions-and-use-opaque-invitations.md](./0011-authorize-organization-actions-and-use-opaque-invitations.md)
- **PostgreSQL RLS Documentation:** https://www.postgresql.org/docs/18/ddl-rowsecurity.html
- **RFC 7231 (HTTP Semantics):** https://tools.ietf.org/html/rfc7231
- **Stripe API Idempotency:** https://stripe.com/docs/api/idempotent_requests
- **AWS DynamoDB Conditional Writes:** https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/WorkingWithItems.html#WorkingWithItems.ConditionalUpdate
