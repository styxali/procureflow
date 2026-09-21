# Idempotency Integrity Runbook

**Document Version:** 1.0
**Last Updated:** 2026-09-24
**Incident Response Level:** P2 (Operations Impact)

---

## Purpose

This runbook provides step-by-step investigation and remediation procedures for idempotency-related integrity issues in ProcureFlow. Use this document when:
- Stuck `IN_PROGRESS` records are detected
- Duplicate business mutations occur despite idempotency
- Audit trail inconsistencies are reported
- Clients report unexpected 409 conflicts or replay behavior

---

## Table of Contents

1. [Pre-Investigation Checklist](#pre-investigation-checklist)
2. [Scenario 1: Stuck IN_PROGRESS Records](#scenario-1-stuck-in_progress-records)
3. [Scenario 2: Duplicate Suppliers Despite Idempotency](#scenario-2-duplicate-suppliers-despite-idempotency)
4. [Scenario 3: Missing Audit Log Entries](#scenario-3-missing-audit-log-entries)
5. [Scenario 4: Unexpected 409 Idempotency Conflicts](#scenario-4-unexpected-409-idempotency-conflicts)
6. [Scenario 5: Authorization Failures on Replay](#scenario-5-authorization-failures-on-replay)
7. [Scenario 6: Orphaned Idempotency Records](#scenario-6-orphaned-idempotency-records)
8. [Data Integrity Verification](#data-integrity-verification)
9. [Recovery Procedures](#recovery-procedures)
10. [Post-Incident Review](#post-incident-review)

---

## Pre-Investigation Checklist

Before investigating, gather the following information:

- [ ] **Timestamp Range:** When did the issue start? When was it detected?
- [ ] **Affected Organization(s):** Which `organization_id` values are impacted?
- [ ] **Affected User(s):** Which `user_id` or email addresses are involved?
- [ ] **Idempotency Key (if known):** SHA-256 hash or plaintext key (if available from client logs)
- [ ] **Operation:** Which operation is affected? (e.g., `supplier.create.v1`)
- [ ] **Error Messages:** HTTP status codes, error messages, or exception stack traces
- [ ] **Database Replica Lag:** Check if read replicas are lagging (should be <1s)
- [ ] **Recent Deployments:** Were there any API or database deployments in the last 24 hours?

---

## Scenario 1: Stuck IN_PROGRESS Records

### Symptoms
- Alert: "Idempotency records in IN_PROGRESS status older than 5 minutes"
- Query returns non-zero count:
  ```sql
  SELECT COUNT(*) FROM idempotency_records
  WHERE status = 'IN_PROGRESS'
    AND created_at < NOW() - INTERVAL '5 minutes';
  ```

### Possible Causes
1. **Application crash or restart** during transaction execution
2. **Long-running transaction** not yet committed
3. **Database connection pool exhaustion**
4. **Deadlock or lock timeout**
5. **Manual intervention** (e.g., developer testing in production)

### Investigation Steps

#### Step 1: Identify Stuck Records
```sql
SELECT
  id,
  organization_id,
  actor_user_id,
  operation,
  key_hash,
  created_at,
  NOW() - created_at AS age
FROM idempotency_records
WHERE status = 'IN_PROGRESS'
ORDER BY created_at ASC;
```

#### Step 2: Check for Active Transactions
```sql
-- PostgreSQL: List all active transactions holding locks on idempotency_records
SELECT
  pid,
  usename,
  application_name,
  client_addr,
  state,
  query_start,
  NOW() - query_start AS query_age,
  wait_event_type,
  wait_event,
  query
FROM pg_stat_activity
WHERE state != 'idle'
  AND query ILIKE '%idempotency_records%'
ORDER BY query_start ASC;
```

#### Step 3: Check for Deadlocks or Lock Waits
```sql
SELECT
  blocked_locks.pid AS blocked_pid,
  blocked_activity.usename AS blocked_user,
  blocking_locks.pid AS blocking_pid,
  blocking_activity.usename AS blocking_user,
  blocked_activity.query AS blocked_statement,
  blocking_activity.query AS blocking_statement
FROM pg_catalog.pg_locks blocked_locks
JOIN pg_catalog.pg_stat_activity blocked_activity ON blocked_activity.pid = blocked_locks.pid
JOIN pg_catalog.pg_locks blocking_locks
  ON blocking_locks.locktype = blocked_locks.locktype
  AND blocking_locks.database IS NOT DISTINCT FROM blocked_locks.database
  AND blocking_locks.relation IS NOT DISTINCT FROM blocked_locks.relation
  AND blocking_locks.page IS NOT DISTINCT FROM blocked_locks.page
  AND blocking_locks.tuple IS NOT DISTINCT FROM blocked_locks.tuple
  AND blocking_locks.virtualxid IS NOT DISTINCT FROM blocked_locks.virtualxid
  AND blocking_locks.transactionid IS NOT DISTINCT FROM blocked_locks.transactionid
  AND blocking_locks.classid IS NOT DISTINCT FROM blocked_locks.classid
  AND blocking_locks.objid IS NOT DISTINCT FROM blocked_locks.objid
  AND blocking_locks.objsubid IS NOT DISTINCT FROM blocked_locks.objsubid
  AND blocking_locks.pid != blocked_locks.pid
JOIN pg_catalog.pg_stat_activity blocking_activity ON blocking_activity.pid = blocking_locks.pid
WHERE NOT blocked_locks.granted;
```

### Resolution Steps

#### If No Active Transaction Exists (Crash/Restart)
The transaction was rolled back automatically by PostgreSQL. The IN_PROGRESS record is an orphan.

**Remediation:**
```sql
-- Delete orphaned IN_PROGRESS records older than 10 minutes
-- (Only if you've confirmed no active transactions are using them)
DELETE FROM idempotency_records
WHERE status = 'IN_PROGRESS'
  AND created_at < NOW() - INTERVAL '10 minutes';
```

**Note:** This is safe because:
- If a transaction was rolled back, the business mutation (e.g., supplier creation) was also rolled back.
- Deleting the orphaned IN_PROGRESS record allows clients to retry the operation with the same key.

#### If Active Transaction Exists
**Do NOT kill the transaction immediately.** Investigate why it's still running:
- Is it waiting on another lock?
- Is it stuck in application code (e.g., network call)?
- Is the query itself expensive?

If the transaction is genuinely stuck and needs to be terminated:
```sql
-- Terminate the connection (rollback will occur automatically)
SELECT pg_terminate_backend(<pid>);
```

Then clean up orphaned IN_PROGRESS records as above.

---

## Scenario 2: Duplicate Suppliers Despite Idempotency

### Symptoms
- Two or more suppliers with identical `code` in the same organization
- Clients report successful 201 responses but different `Supplier.id` values for the same request

### Possible Causes
1. **Idempotency bypassed:** Client used different idempotency keys for the same logical operation
2. **Race condition:** Two clients created the same supplier simultaneously with different keys
3. **Database uniqueness constraint failure:** Index corruption or constraint disabled
4. **Application bug:** Idempotency logic not executed

### Investigation Steps

#### Step 1: Confirm Duplicate Suppliers
```sql
SELECT
  organization_id,
  code,
  COUNT(*) AS duplicate_count,
  ARRAY_AGG(id ORDER BY created_at) AS supplier_ids,
  ARRAY_AGG(created_at ORDER BY created_at) AS creation_times
FROM suppliers
GROUP BY organization_id, code
HAVING COUNT(*) > 1;
```

#### Step 2: Check Idempotency Records for Each Duplicate
```sql
-- For each supplier_id from step 1:
SELECT
  ale.resource_id AS supplier_id,
  ale.idempotency_record_id,
  ir.key_hash,
  ir.request_fingerprint,
  ir.created_at AS idempotency_created_at,
  s.created_at AS supplier_created_at
FROM audit_log_entries ale
JOIN idempotency_records ir ON ale.idempotency_record_id = ir.id
JOIN suppliers s ON ale.resource_id = s.id
WHERE ale.resource_id IN ('<supplier-id-1>', '<supplier-id-2>')
  AND ale.action = 'supplier.created'
ORDER BY ir.created_at;
```

#### Step 3: Verify Uniqueness Constraint
```sql
-- Check if the unique index exists and is valid
SELECT
  indexname,
  indexdef
FROM pg_indexes
WHERE tablename = 'suppliers'
  AND indexdef ILIKE '%organization_id%code%';

-- Verify constraint is enforced
SELECT
  conname,
  contype,
  convalidated
FROM pg_constraint
WHERE conrelid = 'suppliers'::regclass
  AND contype = 'u';
```

### Resolution Steps

#### If Different Idempotency Keys Were Used
**Root Cause:** Client bug (regenerating keys on retry).

**Remediation:**
1. Identify the "correct" supplier (typically the earliest `created_at`).
2. Update references to point to the correct supplier.
3. Soft-delete duplicate suppliers (add `deleted_at` column) or hard-delete if no references exist.
4. Notify the client development team to fix key generation logic.

#### If Uniqueness Constraint Is Missing or Invalid
**Root Cause:** Database integrity issue.

**Remediation:**
1. Restore the unique index:
   ```sql
   CREATE UNIQUE INDEX CONCURRENTLY "suppliers_organization_id_code_key"
     ON suppliers (organization_id, code);
   ```
2. Deduplicate existing data before enforcing the constraint (see Resolution above).

---

## Scenario 3: Missing Audit Log Entries

### Symptoms
- Supplier exists in `suppliers` table
- No corresponding entry in `audit_log_entries` for `supplier.created` action

### Possible Causes
1. **Transaction rollback:** Supplier creation rolled back, but query was against stale read replica
2. **RLS policy blocking SELECT:** Querying user lacks permission to view audit logs
3. **Application bug:** Audit logging skipped in code path

### Investigation Steps

#### Step 1: Verify Supplier Exists
```sql
SELECT id, organization_id, code, name, created_at
FROM suppliers
WHERE id = '<supplier-id>';
```

#### Step 2: Check Audit Logs with Admin Privileges
```sql
-- Run as database superuser or procureflow_owner to bypass RLS
SET ROLE procureflow_owner;

SELECT *
FROM audit_log_entries
WHERE resource_type = 'supplier'
  AND resource_id = '<supplier-id>';

RESET ROLE;
```

#### Step 3: Check Idempotency Record
```sql
SET ROLE procureflow_owner;

SELECT *
FROM idempotency_records
WHERE response_body->>'id' = '<supplier-id>';

RESET ROLE;
```

### Resolution Steps

#### If Audit Entry Exists (RLS Issue)
**Root Cause:** Querying user lacks organization membership or RLS policy is too restrictive.

**Remediation:** Verify the query is executed with correct `app.current_organization_id` and `app.current_user_id` settings.

#### If Audit Entry Does NOT Exist
**Root Cause:** Transaction rolled back or audit logging was skipped.

**Remediation:**
1. If supplier exists but no audit entry, manually create audit entry:
   ```sql
   -- ONLY if you've confirmed this is a legitimate supplier creation
   INSERT INTO audit_log_entries (
     organization_id,
     actor_user_id,
     action,
     resource_type,
     resource_id,
     metadata,
     idempotency_record_id
   )
   SELECT
     s.organization_id,
     ir.actor_user_id,
     'supplier.created',
     'supplier',
     s.id,
     jsonb_build_object('code', s.code, 'name', s.name),
     ir.id
   FROM suppliers s
   JOIN idempotency_records ir ON ir.response_body->>'id' = s.id::TEXT
   WHERE s.id = '<supplier-id>';
   ```

2. Investigate application logs to determine why audit logging was skipped.

---

## Scenario 4: Unexpected 409 Idempotency Conflicts

### Symptoms
- Client receives HTTP 409 "Idempotency key was already used for a different request."
- Client claims they're using the key correctly (same payload)

### Possible Causes
1. **Request normalization bug:** Request fingerprint calculation differs between client and server
2. **Clock skew:** Client timestamp included in fingerprint, causing mismatch
3. **Extra whitespace or casing differences:** JSON serialization inconsistencies
4. **Client reusing key across different operations by mistake**

### Investigation Steps

#### Step 1: Retrieve Idempotency Record
```sql
-- If client provides plaintext key, compute hash:
-- key_hash = sha256(idempotency_key)

SELECT
  id,
  organization_id,
  actor_user_id,
  operation,
  request_fingerprint,
  response_body,
  created_at
FROM idempotency_records
WHERE key_hash = '<sha256-hex>'
  AND organization_id = '<org-id>'
  AND actor_user_id = '<user-id>'
  AND operation = 'supplier.create.v1';
```

#### Step 2: Compare Fingerprints
Ask the client to provide:
1. The idempotency key they used
2. The exact JSON payload they sent

Compute the expected fingerprint:
```typescript
import { createHash } from 'crypto';

const normalized = JSON.stringify({
  code: "their-code",
  name: "Their Name",
  organizationId: "their-org-id",
});

const expectedFingerprint = createHash('sha256')
  .update(normalized)
  .digest('hex');

console.log('Expected:', expectedFingerprint);
console.log('Actual:', actualFingerprintFromDB);
```

### Resolution Steps

#### If Fingerprints Don't Match
**Root Cause:** Client is sending different payloads with the same key.

**Remediation:**
1. Instruct client to generate a new idempotency key.
2. Review client code to ensure keys are scoped correctly.

#### If Fingerprints Should Match
**Root Cause:** Fingerprint calculation bug in server or client.

**Remediation:**
1. File a bug report with reproduction steps.
2. As a temporary workaround, client can use a new idempotency key.

---

## Scenario 5: Authorization Failures on Replay

### Symptoms
- Client receives HTTP 403 "Insufficient organization permission." on replay
- Original request succeeded (HTTP 201)

### Possible Causes
1. **User role changed:** User was demoted from OWNER to MEMBER after original request
2. **Membership revoked:** User removed from organization entirely
3. **RLS policy changed:** Authorization logic was modified in deployment

### Investigation Steps

#### Step 1: Check Current Membership
```sql
SELECT
  om.organization_id,
  om.user_id,
  om.role,
  om.created_at,
  om.updated_at
FROM organization_memberships om
WHERE om.user_id = '<user-id>'
  AND om.organization_id = '<org-id>';
```

#### Step 2: Check Membership History (if audit trail exists)
```sql
-- This query assumes audit logging for membership changes exists
SELECT *
FROM audit_log_entries
WHERE resource_type = 'organization_membership'
  AND resource_id = '<membership-id>'
ORDER BY created_at DESC;
```

### Resolution Steps

**Root Cause:** User's authorization changed after the original request.

**Remediation:**
- **Expected behavior:** Authorization is checked on every request, including replays. This is by design.
- If the user needs to replay the request, their role must be restored, or they must use a new idempotency key with a user who has the required permission.

---

## Scenario 6: Orphaned Idempotency Records

### Symptoms
- Idempotency records exist with `status = 'COMPLETED'` and `response_status_code = 201`
- No corresponding supplier or audit entry exists

### Possible Causes
1. **Manual data deletion:** Supplier was manually deleted from database
2. **Failed foreign key constraint:** Audit entry FK to idempotency record prevents cleanup
3. **Database restore:** Database restored to earlier point in time

### Investigation Steps

#### Step 1: Find Orphaned Records
```sql
SELECT
  ir.id AS idempotency_record_id,
  ir.response_body->>'id' AS supplier_id,
  ir.created_at
FROM idempotency_records ir
WHERE ir.status = 'COMPLETED'
  AND ir.operation = 'supplier.create.v1'
  AND NOT EXISTS (
    SELECT 1 FROM suppliers s
    WHERE s.id = (ir.response_body->>'id')::UUID
  );
```

#### Step 2: Check if Audit Entries Exist
```sql
SELECT ale.*
FROM audit_log_entries ale
WHERE ale.idempotency_record_id = '<idempotency-record-id>';
```

### Resolution Steps

**Remediation:**
- If audit entries exist but supplier is missing, this indicates manual deletion or data corruption.
- **Do NOT delete the idempotency record or audit entry.** These provide historical evidence of the operation.
- If the supplier needs to be recreated, the client must use a new idempotency key (the old key will replay the cached 201 response with the now-missing supplier ID).

---

## Data Integrity Verification

Run these queries periodically (e.g., daily) to verify idempotency and audit integrity:

### Check 1: No Orphaned IN_PROGRESS Records
```sql
SELECT COUNT(*) AS orphaned_in_progress
FROM idempotency_records
WHERE status = 'IN_PROGRESS'
  AND created_at < NOW() - INTERVAL '10 minutes';

-- Expected: 0
```

### Check 2: All COMPLETED Records Have Response Data
```sql
SELECT COUNT(*) AS incomplete_completed
FROM idempotency_records
WHERE status = 'COMPLETED'
  AND (response_status_code IS NULL OR response_body IS NULL);

-- Expected: 0
```

### Check 3: All Suppliers Have Audit Entries
```sql
SELECT COUNT(*) AS suppliers_without_audit
FROM suppliers s
WHERE NOT EXISTS (
  SELECT 1 FROM audit_log_entries ale
  WHERE ale.resource_type = 'supplier'
    AND ale.resource_id = s.id
    AND ale.action = 'supplier.created'
);

-- Expected: 0 (or very small number if recent transactions in flight)
```

### Check 4: All Audit Entries Have Valid Idempotency Records
```sql
SELECT COUNT(*) AS audit_without_idempotency
FROM audit_log_entries ale
WHERE ale.idempotency_record_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM idempotency_records ir
    WHERE ir.id = ale.idempotency_record_id
  );

-- Expected: 0
```

### Check 5: RLS Is Enabled and Forced
```sql
SELECT
  relname,
  relrowsecurity,
  relforcerowsecurity
FROM pg_class
WHERE relname IN ('idempotency_records', 'audit_log_entries')
  AND relkind = 'r';

-- Expected: relrowsecurity = true, relforcerowsecurity = true for both
```

---

## Recovery Procedures

### Procedure 1: Clean Up Orphaned IN_PROGRESS Records

**When to Use:** After confirming no active transactions are using the records.

```sql
-- Step 1: Identify orphans
SELECT id, created_at, NOW() - created_at AS age
FROM idempotency_records
WHERE status = 'IN_PROGRESS'
  AND created_at < NOW() - INTERVAL '10 minutes';

-- Step 2: Delete orphans
DELETE FROM idempotency_records
WHERE status = 'IN_PROGRESS'
  AND created_at < NOW() - INTERVAL '10 minutes';
```

### Procedure 2: Manually Complete a Stuck Record

**When to Use:** When you've verified the business operation succeeded but the record is stuck IN_PROGRESS.

```sql
UPDATE idempotency_records
SET
  status = 'COMPLETED',
  response_status_code = 201,
  response_body = jsonb_build_object(
    'id', '<supplier-id>',
    'organizationId', '<org-id>',
    'code', '<code>',
    'name', '<name>',
    'createdAt', '<timestamp>',
    'updatedAt', '<timestamp>'
  ),
  completed_at = NOW()
WHERE id = '<idempotency-record-id>';
```

### Procedure 3: Force Expire an Idempotency Key

**When to Use:** Client needs to reuse a key before 24 hours (emergency only).

```sql
UPDATE idempotency_records
SET expires_at = NOW() - INTERVAL '1 hour'
WHERE key_hash = '<sha256-hex>'
  AND organization_id = '<org-id>'
  AND actor_user_id = '<user-id>'
  AND operation = 'supplier.create.v1';
```

---

## Post-Incident Review

After resolving an idempotency integrity issue, complete the following:

1. **Document the incident:**
   - Timestamp of detection
   - Affected resources (org IDs, user IDs, supplier IDs)
   - Root cause
   - Resolution steps taken
   - Time to resolution

2. **Update monitoring:**
   - Add new alerts if gaps were identified
   - Adjust thresholds if false positives occurred

3. **Code review:**
   - If application bug, file and fix issue
   - Add regression test to prevent recurrence

4. **Client communication:**
   - If client bug, provide reproduction steps and fix guidance
   - Update operations guide if needed

5. **Database health check:**
   - Run all integrity verification queries
   - Verify RLS policies are intact
   - Check for index corruption: `REINDEX TABLE idempotency_records;`

---

## Emergency Contacts

- **Database On-Call:** [Your DB Team Contact]
- **API On-Call:** [Your API Team Contact]
- **Security Team:** [Your Security Team Contact]
- **Escalation Path:** P2 → P1 if customer-impacting or data integrity compromised

---

## Related Documents

- [Idempotency Operations Guide](../guides/idempotency-operations.md)
- [ADR-0012: Idempotency and Audit Infrastructure](../adr/0012-implement-idempotency-and-audit-infrastructure.md)
- [Database RLS Runbook](./database-rls.md) _(if exists)_
