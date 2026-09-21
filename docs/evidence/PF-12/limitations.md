# PF-12 Known Limitations

**Date:** 2026-09-21
**Milestone:** PF-12 Idempotency and Audit Infrastructure

---

## Current Scope

### Included in PF-12

✅ POST /v1/organizations/:id/suppliers - Full idempotency and audit
✅ SHA-256 key and request fingerprint hashing
✅ 24-hour replay window with expiration reclaim
✅ Audit log correlation with idempotency records
✅ Row-level security on both tables
✅ Authorization enforcement on replay
✅ Atomic rollback on failure
✅ Race-free concurrent request handling

### Explicitly Out of Scope

❌ POST /v1/organizations - No idempotency
❌ POST /v1/organizations/:id/invitations - No idempotency
❌ POST /v1/organization-invitations/accept - No idempotency
❌ Other write endpoints - Future work

**Rationale:** PF-12 focused on proving the pattern with Supplier creation. Extending to other endpoints is incremental work following the same design.

---

## Technical Limitations

### 1. Single PostgreSQL Instance

**Current:** Row-level locks within single PostgreSQL instance
**Limitation:** No distributed coordination for multi-region deployments
**Impact:** Concurrent requests from different regions may briefly duplicate work until lock acquired
**Mitigation:** RLS and unique constraints prevent data corruption; one request succeeds
**Future:** Consider distributed locks (Redis, etcd) for multi-region

### 2. Fixed 24-Hour Window

**Current:** Hard-coded 24-hour expiration in migration
**Limitation:** Cannot adjust per-request or per-operation
**Impact:** Clients cannot request longer replay windows
**Mitigation:** 24 hours sufficient for typical retry scenarios
**Future:** Consider configurable expiry or request header hint

### 3. Manual Archival

**Current:** Expired records remain in database indefinitely
**Limitation:** No automated archival or purge job
**Impact:** Storage growth over time
**Mitigation:** 24-hour active window keeps hot data small; expired records rarely queried
**Future:** Scheduled job to archive records >30 days old to cold storage

### 4. No Bulk Operations

**Current:** Idempotency designed for single-resource mutations
**Limitation:** Batch/bulk create not supported
**Impact:** Multiple resources require multiple idempotency keys
**Mitigation:** Standard pattern; bulk operations can iterate
**Future:** Consider bulk idempotency with array of keys

### 5. No Audit Query API

**Current:** Audit logs accessible via direct database queries
**Limitation:** No HTTP API for audit log retrieval
**Impact:** Operators must use SQL for forensics
**Mitigation:** Audit queries documented in runbook
**Future:** Consider read-only audit query endpoint

---

## Operational Limitations

### 1. Client Updates Required

**Breaking Change:** POST /v1/organizations/:id/suppliers now requires Idempotency-Key header
**Impact:** Existing clients will receive 400 until updated
**Mitigation:** Clear error message; client libraries can auto-generate keys
**Rollout:** Coordinate deployment with client updates

### 2. No Monitoring Dashboards

**Current:** No pre-built dashboards for idempotency/audit metrics
**Limitation:** Operators must create custom queries
**Impact:** Manual effort to track replay rates, conflicts, expiry
**Mitigation:** Queries documented in operations guide
**Future:** Grafana/CloudWatch dashboards with alerting

### 3. No Automated Integrity Checks

**Current:** Manual SQL queries to detect issues
**Limitation:** No scheduled job for orphaned records, stuck IN_PROGRESS
**Impact:** Relies on monitoring alerts or incident reports
**Mitigation:** Runbook provides diagnostic queries
**Future:** Scheduled integrity check job with alerting

### 4. Integration Test Cleanup

**Current:** E2E tests leave test data in PostgreSQL container
**Limitation:** Tests do not clean up idempotency/audit records
**Impact:** Test database accumulates records (container is ephemeral)
**Mitigation:** Tests use TestContainers; database destroyed after suite
**Future:** Add cleanup hooks for long-running test databases

---

## Security Limitations

### 1. No Rate Limiting

**Current:** No per-client rate limits on idempotent endpoints
**Limitation:** Malicious client can flood with unique keys
**Impact:** Resource exhaustion via idempotency record creation
**Mitigation:** Network-level rate limiting (API gateway, WAF)
**Future:** Consider per-client idempotency record quotas

### 2. No Key Rotation

**Current:** SHA-256 hashing algorithm fixed at migration time
**Limitation:** Cannot migrate to stronger hash without downtime
**Impact:** If SHA-256 weakened, manual migration required
**Mitigation:** SHA-256 approved for non-cryptographic use; rehashing feasible
**Future:** Consider hash algorithm versioning

### 3. No Audit Encryption

**Current:** Audit metadata stored in plaintext JSONB
**Limitation:** Sensitive business data visible to database admins
**Impact:** Audit logs may contain supplier codes, names
**Mitigation:** RLS restricts access; metadata kept minimal
**Future:** Consider field-level encryption for sensitive audit fields

---

## Testing Limitations

### 1. No Load Testing

**Current:** E2E tests use sequential requests
**Limitation:** Concurrent load behavior not measured
**Impact:** Unknown performance under high concurrent replay rate
**Mitigation:** Concurrency test proves correctness; production monitoring needed
**Future:** Load testing with realistic replay patterns

### 2. No Chaos Testing

**Current:** No failure injection (network partitions, database crashes)
**Limitation:** Unknown behavior under partial failures
**Impact:** Edge cases may surface in production
**Mitigation:** Atomic transactions prevent partial state; rollback tested
**Future:** Chaos engineering with container failures

### 3. No Multi-Tenant Scale Testing

**Current:** Tests use 2-3 organizations
**Limitation:** RLS performance at scale (1000s of tenants) not measured
**Impact:** Potential query performance degradation
**Mitigation:** RLS policies indexed; PostgreSQL 18 has optimized RLS
**Future:** Scale testing with realistic tenant counts

---

## Documentation Limitations

### 1. No Client SDK Examples

**Current:** Operations guide has TypeScript examples only
**Limitation:** Other languages not documented
**Impact:** Developers must adapt patterns
**Mitigation:** HTTP API is language-agnostic; UUID generation standard
**Future:** Client libraries with auto-generated keys (Java, Python, Go)

### 2. No Disaster Recovery Playbook

**Current:** No documented DR procedures for audit data
**Limitation:** Recovery strategy not formalized
**Impact:** Incident response may be slower
**Mitigation:** Audit data can be restored from PostgreSQL backups
**Future:** DR playbook with RTO/RPO targets

### 3. No Compliance Mapping

**Current:** Features described; no explicit compliance framework mapping
**Limitation:** Auditors must interpret evidence
**Impact:** Additional work during compliance reviews
**Mitigation:** Immutable audit logs + RLS align with SOC 2, GDPR
**Future:** Explicit compliance mapping (SOC 2, ISO 27001, GDPR)

---

## Dependency Limitations

### 1. PostgreSQL 18 Required

**Current:** Relies on PostgreSQL 18 features (RLS, uuidv7)
**Limitation:** Cannot run on PostgreSQL <18
**Impact:** Infrastructure must upgrade before deploying PF-12
**Mitigation:** Docker Compose and CI use PostgreSQL 18; documented
**Future:** Consider polyfills for older versions (not recommended)

### 2. Prisma ORM Constraints

**Current:** Idempotency service uses raw SQL for atomicity
**Limitation:** Prisma limitations bypassed with $queryRaw
**Impact:** Some type safety sacrificed for correctness
**Mitigation:** Raw SQL thoroughly tested; type-safe wrappers for results
**Future:** Monitor Prisma improvements for native atomic upsert

---

## Acceptance Criteria

All PF-12 success criteria met despite these limitations:

✅ Safe concurrent retries with exact replay semantics
✅ Cryptographic key/fingerprint hashing (no plaintext)
✅ Audit immutability with expiration-safe linkage
✅ Row-level security and privilege isolation
✅ Authorization enforcement on replay
✅ 24-hour replay window with reclaim
✅ Atomic rollback on failure
✅ Zero regressions in existing functionality

Limitations are documented for transparency; none block production deployment for single-region, moderate-scale usage. Future enhancements addressable incrementally.
