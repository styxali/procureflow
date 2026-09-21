# Idempotency Operations Guide

**Document Version:** 1.0
**Last Updated:** 2026-09-24
**Applies To:** PF-12 and later

---

## Overview

This guide provides practical instructions for using, monitoring, and troubleshooting ProcureFlow's idempotency infrastructure. It is intended for:
- **Client Developers:** Implementing idempotent API requests.
- **Backend Engineers:** Debugging idempotency-related issues.
- **Operations Teams:** Monitoring and maintaining idempotency health.

---

## Table of Contents

1. [Client Implementation](#client-implementation)
2. [Key Generation Best Practices](#key-generation-best-practices)
3. [Error Handling](#error-handling)
4. [Retry Strategy](#retry-strategy)
5. [Monitoring and Observability](#monitoring-and-observability)
6. [Querying Audit Logs](#querying-audit-logs)
7. [Expired Key Behavior](#expired-key-behavior)
8. [Security Considerations](#security-considerations)
9. [Common Pitfalls](#common-pitfalls)

---

## Client Implementation

### Basic Request Example

```typescript
import { randomUUID } from 'crypto';

async function createSupplier(
  organizationId: string,
  code: string,
  name: string,
  accessToken: string
): Promise<Supplier> {
  // Generate a unique UUIDv4 for this specific request
  const idempotencyKey = randomUUID();

  const response = await fetch(
    `https://api.procureflow.com/v1/organizations/${organizationId}/suppliers`,
    {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Idempotency-Key': idempotencyKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ code, name }),
    }
  );

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${await response.text()}`);
  }

  return response.json();
}
```

### Client-Side Key Storage

For retry-safe implementations, persist the idempotency key alongside the request intent:

```typescript
interface PendingRequest {
  idempotencyKey: string;
  organizationId: string;
  code: string;
  name: string;
  createdAt: Date;
}

class SupplierClient {
  private pendingRequests = new Map<string, PendingRequest>();

  async createSupplierSafe(
    organizationId: string,
    code: string,
    name: string,
    accessToken: string
  ): Promise<Supplier> {
    const requestKey = `${organizationId}:${code}`;

    // Check if we already have a pending request for this exact operation
    let pending = this.pendingRequests.get(requestKey);

    if (!pending) {
      // First attempt: generate and store new idempotency key
      pending = {
        idempotencyKey: randomUUID(),
        organizationId,
        code,
        name,
        createdAt: new Date(),
      };
      this.pendingRequests.set(requestKey, pending);
    }

    try {
      const supplier = await this.sendRequest(pending, accessToken);

      // Success: remove pending request
      this.pendingRequests.delete(requestKey);
      return supplier;
    } catch (error) {
      // On network/timeout errors, keep the pending request for retry
      // On 4xx errors (except 409), delete and fail
      if (error instanceof HttpError && error.status >= 400 && error.status < 500 && error.status !== 409) {
        this.pendingRequests.delete(requestKey);
      }
      throw error;
    }
  }

  private async sendRequest(
    pending: PendingRequest,
    accessToken: string
  ): Promise<Supplier> {
    const response = await fetch(
      `https://api.procureflow.com/v1/organizations/${pending.organizationId}/suppliers`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Idempotency-Key': pending.idempotencyKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          code: pending.code,
          name: pending.name,
        }),
      }
    );

    if (!response.ok) {
      const text = await response.text();
      throw new HttpError(response.status, text);
    }

    return response.json();
  }
}
```

---

## Key Generation Best Practices

### ✅ DO

1. **Generate UUIDv4 on the client:**
   ```typescript
   import { randomUUID } from 'crypto'; // Node.js
   const key = randomUUID();
   ```

2. **Generate a new key for each distinct business operation:**
   - Different suppliers → different keys
   - Same supplier, different fields → different keys

3. **Persist keys with request metadata before sending:**
   - Enables safe retries after crashes or network failures

4. **Use the same key for retries of the same logical operation:**
   - Network timeout → retry with same key
   - HTTP 500/502/503 → retry with same key

### ❌ DON'T

1. **Don't use sequential or predictable keys:**
   ```typescript
   // ❌ WRONG
   const key = `supplier-${organizationId}-${counter++}`;
   ```

2. **Don't reuse keys across different operations:**
   ```typescript
   // ❌ WRONG
   const key = randomUUID();
   await createSupplier(orgId, 'acme', 'ACME Corp', key);
   await createSupplier(orgId, 'globex', 'Globex Inc', key); // Different operation!
   ```

3. **Don't generate a new key on every retry:**
   ```typescript
   // ❌ WRONG
   for (let i = 0; i < 3; i++) {
     try {
       const key = randomUUID(); // New key each time defeats idempotency!
       return await createSupplier(orgId, code, name, key);
     } catch (error) {
       // retry...
     }
   }
   ```

4. **Don't use UUIDv7, v1, or other non-v4 variants:**
   - The API strictly validates for v4 and will return HTTP 400

---

## Error Handling

### HTTP Status Codes

| Status | Meaning | Retry? | Action |
| :--- | :--- | :---: | :--- |
| **201 Created** | Success (new or replay) | No | Extract `Supplier.id` from response body |
| **400 Bad Request** | Invalid key or request | No | Fix request payload or key format; generate new key |
| **401 Unauthorized** | Authentication failed | No | Refresh access token |
| **403 Forbidden** | Insufficient permission | No | User lacks `supplier:create` permission |
| **404 Not Found** | Organization not found | No | Verify organization exists and user is a member |
| **409 Conflict** | Key reused with different payload OR supplier code exists | No | See [409 Handling](#409-conflict-handling) |
| **500 Internal Server Error** | Server error | Yes | Retry with same key and exponential backoff |
| **502/503/504** | Gateway/service unavailable | Yes | Retry with same key and exponential backoff |

### 409 Conflict Handling

HTTP 409 has two distinct meanings:

#### 1. Idempotency Key Conflict
**Response:**
```json
{
  "statusCode": 409,
  "error": "Conflict",
  "message": "Idempotency key was already used for a different request."
}
```

**Cause:** You reused an idempotency key with a different request payload (different `code` or `name`).

**Action:**
- **Generate a new idempotency key** and retry.
- Do NOT retry with the same key—it will continue to fail.
- Review client logic to ensure keys are scoped correctly to each unique operation.

#### 2. Supplier Code Conflict
**Response:**
```json
{
  "statusCode": 409,
  "error": "Conflict",
  "message": "Supplier code already exists."
}
```

**Cause:** A supplier with the same `code` already exists in this organization.

**Action:**
- **Do NOT retry.** This is a business constraint violation.
- Either:
  - Use a different supplier code, or
  - Fetch the existing supplier if it meets your needs.

---

## Retry Strategy

### Recommended Retry Logic

```typescript
async function createSupplierWithRetry(
  organizationId: string,
  code: string,
  name: string,
  accessToken: string,
  maxRetries = 3
): Promise<Supplier> {
  const idempotencyKey = randomUUID();
  let lastError: Error;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await createSupplier(organizationId, code, name, accessToken, idempotencyKey);
    } catch (error) {
      lastError = error as Error;

      // Don't retry on 4xx errors (except 5xx-like issues)
      if (error instanceof HttpError && error.status >= 400 && error.status < 500) {
        throw error;
      }

      // Exponential backoff: 1s, 2s, 4s
      const delayMs = Math.pow(2, attempt - 1) * 1000;
      await sleep(delayMs);
    }
  }

  throw lastError!;
}
```

### Retry Decision Tree

```
┌─────────────────────┐
│  Send Request       │
│  (with Idem Key)    │
└──────┬──────────────┘
       │
       ├─ 201 ──────────────────► Success (return response)
       │
       ├─ 400/403/404 ──────────► Client Error (fail, fix request)
       │
       ├─ 409 "key conflict" ───► Generate new key, retry
       │
       ├─ 409 "code exists" ────► Business conflict (fail, choose new code)
       │
       ├─ 500/502/503/504 ──────► Retry with SAME key + backoff
       │
       └─ Network timeout/error ► Retry with SAME key + backoff
```

---

## Monitoring and Observability

### Key Metrics

1. **Idempotency Replay Rate**
   ```sql
   -- Percentage of requests that were replayed (cached responses)
   SELECT
     COUNT(*) FILTER (WHERE status = 'COMPLETED' AND response_body IS NOT NULL) AS total_completed,
     COUNT(*) FILTER (WHERE completed_at < updated_at) AS replayed_count
   FROM idempotency_records
   WHERE created_at > NOW() - INTERVAL '1 hour';
   ```

2. **Idempotency Key Conflict Rate**
   ```sql
   -- Count 409 "key conflict" errors in application logs
   -- OR track IdempotencyKeyConflictError exceptions
   ```

3. **Active IN_PROGRESS Records (Should Be Zero)**
   ```sql
   SELECT COUNT(*)
   FROM idempotency_records
   WHERE status = 'IN_PROGRESS';
   ```
   - A non-zero count indicates uncommitted transactions or integrity issues.

4. **Expired Key Reclaim Events**
   ```sql
   SELECT COUNT(*)
   FROM idempotency_records
   WHERE expires_at < NOW();
   ```

### Alerting Thresholds

- **Critical:** `IN_PROGRESS` records older than 5 minutes → possible transaction hang or deadlock.
- **Warning:** Replay rate > 10% → excessive client retries or network instability.
- **Warning:** Idempotency key conflict rate > 1% → client key generation logic issue.

---

## Querying Audit Logs

### Find All Supplier Creations by a User

```sql
SELECT
  ale.id,
  ale.created_at,
  ale.action,
  ale.resource_id,
  ale.metadata->>'code' AS supplier_code,
  ale.metadata->>'name' AS supplier_name,
  ir.key_hash,
  ir.response_status_code
FROM audit_log_entries ale
LEFT JOIN idempotency_records ir ON ale.idempotency_record_id = ir.id
WHERE ale.organization_id = '<org-id>'
  AND ale.actor_user_id = '<user-id>'
  AND ale.resource_type = 'supplier'
  AND ale.action = 'supplier.created'
ORDER BY ale.created_at DESC
LIMIT 100;
```

### Find All Operations Using a Specific Idempotency Key

```sql
-- Given idempotency key: e.g., 'a7f3c8e4-5b2d-4f9a-8c3e-1d6f2a9b4e7c'
-- Compute key_hash = sha256(idempotency_key)

SELECT
  ir.id AS idempotency_record_id,
  ir.created_at,
  ir.status,
  ir.response_status_code,
  ir.expires_at,
  ale.action,
  ale.resource_type,
  ale.resource_id,
  ale.metadata
FROM idempotency_records ir
LEFT JOIN audit_log_entries ale ON ale.idempotency_record_id = ir.id
WHERE ir.organization_id = '<org-id>'
  AND ir.actor_user_id = '<user-id>'
  AND ir.operation = 'supplier.create.v1'
  AND ir.key_hash = '<sha256-hex>'
ORDER BY ir.created_at DESC;
```

### Audit All Supplier Creations in an Organization (Last 7 Days)

```sql
SELECT
  ale.created_at,
  u.email AS actor_email,
  ale.action,
  ale.resource_id AS supplier_id,
  ale.metadata->>'code' AS supplier_code,
  ale.metadata->>'name' AS supplier_name
FROM audit_log_entries ale
JOIN users u ON ale.actor_user_id = u.id
WHERE ale.organization_id = '<org-id>'
  AND ale.resource_type = 'supplier'
  AND ale.action = 'supplier.created'
  AND ale.created_at > NOW() - INTERVAL '7 days'
ORDER BY ale.created_at DESC;
```

---

## Expired Key Behavior

### Expiry Timeline

- **0-24 hours:** Key is **active**. Identical requests replay cached responses.
- **After 24 hours:** Key is **expired**. Next request with the same key reclaims it:
  - Updates `status` to `IN_PROGRESS`
  - Updates `request_fingerprint` to match the new request
  - Updates `expires_at` to `NOW() + 24 hours`
  - Re-executes business logic
  - Updates `status` to `COMPLETED` with new response

### Historical Audit Preservation

**Important:** Expired key reclaim **never deletes or modifies** historical audit entries.

Example:
1. Day 1: Alice creates supplier "ACME" with key `K1` → audit entry `A1` created.
2. Day 26: Key `K1` expires.
3. Day 26: Alice creates supplier "Globex" with key `K1` → key reclaimed, new audit entry `A2` created.
4. Result: Both `A1` and `A2` exist in `audit_log_entries`. Historical evidence of "ACME" creation is preserved.

### Querying Expired Keys

```sql
SELECT
  id,
  organization_id,
  actor_user_id,
  operation,
  status,
  created_at,
  expires_at
FROM idempotency_records
WHERE expires_at < NOW()
ORDER BY expires_at ASC
LIMIT 100;
```

---

## Security Considerations

### 1. Never Log Plaintext Idempotency Keys

**❌ DON'T:**
```typescript
logger.info('Creating supplier', {
  organizationId,
  code,
  idempotencyKey, // ❌ SENSITIVE
});
```

**✅ DO:**
```typescript
import { createHash } from 'crypto';

const keyHash = createHash('sha256').update(idempotencyKey).digest('hex');

logger.info('Creating supplier', {
  organizationId,
  code,
  keyHash, // ✅ Safe to log
});
```

### 2. Treat Idempotency Keys as Sensitive Credentials

- Store idempotency keys securely alongside request metadata.
- Never expose idempotency keys in URLs, query parameters, or public logs.
- Rotate keys if compromised (generate new keys for new operations).

### 3. RLS Enforcement

- Idempotency records are scoped per `(organization_id, actor_user_id)`.
- Postgres RLS ensures users cannot:
  - View other users' idempotency records within the same organization.
  - Access idempotency records from other organizations.

### 4. Authorization Still Runs on Replay

Even if a request is replayed (cached response), the system still:
1. Verifies the JWT access token.
2. Resolves the authenticated user.
3. Checks organization membership.
4. Validates the required permission (`supplier:create`).

**Scenario:** Alice (OWNER) creates a supplier. Alice's role is later demoted to MEMBER. Alice retries with the same idempotency key → **HTTP 403 Forbidden** (authorization fails).

---

## Common Pitfalls

### Pitfall 1: Generating New Keys on Retry

**Problem:**
```typescript
// ❌ WRONG
async function createSupplierBuggy(org, code, name, token) {
  for (let i = 0; i < 3; i++) {
    try {
      const key = randomUUID(); // New key each retry!
      return await api.createSupplier(org, code, name, token, key);
    } catch (error) {
      // retry...
    }
  }
}
```

**Consequence:** Each retry is treated as a new operation. If the first request succeeded but the response was lost, you'll create duplicate suppliers.

**Fix:** Generate the key once before the retry loop.

---

### Pitfall 2: Reusing Keys Across Different Operations

**Problem:**
```typescript
// ❌ WRONG
const sharedKey = randomUUID();
await api.createSupplier(orgId, 'acme', 'ACME', token, sharedKey);
await api.createSupplier(orgId, 'globex', 'Globex', token, sharedKey); // Same key!
```

**Consequence:** Second request returns HTTP 409 "Idempotency key was already used for a different request."

**Fix:** Generate a unique key for each distinct supplier creation.

---

### Pitfall 3: Ignoring 409 Conflict Types

**Problem:**
```typescript
// ❌ WRONG
try {
  return await api.createSupplier(org, code, name, token, key);
} catch (error) {
  if (error.status === 409) {
    // Blindly retry with new key
    return await api.createSupplier(org, code, name, token, randomUUID());
  }
}
```

**Consequence:** If the 409 was a **supplier code conflict** (business constraint), retrying with a new idempotency key will still fail because the supplier code already exists.

**Fix:** Parse the error message to distinguish idempotency conflicts from business conflicts.

---

### Pitfall 4: Not Persisting Keys Before Sending

**Problem:**
```typescript
// ❌ RISKY
async function createSupplier(org, code, name, token) {
  const key = randomUUID();
  return await api.createSupplier(org, code, name, token, key);
  // If the process crashes after API success but before return, the key is lost.
  // Retry will generate a new key → duplicate supplier.
}
```

**Fix:** Persist the key alongside the request metadata before sending:
```typescript
// ✅ SAFE
async function createSupplier(org, code, name, token) {
  const key = randomUUID();
  await storage.savePendingRequest({ key, org, code, name });

  try {
    const supplier = await api.createSupplier(org, code, name, token, key);
    await storage.deletePendingRequest(key);
    return supplier;
  } catch (error) {
    // Key is persisted; can safely retry
    throw error;
  }
}
```

---

## Summary

**Key Takeaways:**
1. **Generate UUIDv4 keys on the client** before sending requests.
2. **Persist keys with request metadata** for crash-safe retries.
3. **Reuse the same key** for retries of the same logical operation.
4. **Never log plaintext keys**—log SHA-256 hashes only.
5. **Distinguish 409 conflict types**: idempotency vs. business constraint.
6. **Retry on 5xx and network errors** with exponential backoff.
7. **Don't retry on 4xx errors** (except where explicitly safe).
8. **Monitor replay rates, key conflicts, and IN_PROGRESS records** for operational health.

For troubleshooting assistance, refer to the [Idempotency Integrity Runbook](../runbooks/idempotency-integrity.md).
