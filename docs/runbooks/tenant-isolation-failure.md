# Runbook: Tenant Isolation Failure & Cross-Tenant Access Incident Response

**Severity:** P0 (Critical Security Incident)
**Target Audience:** Security Operations, Database Reliability Engineers, Backend Core Engineers
**Classification:** Operational Security Runbook

---

## 1. Overview & Immediate Response Protocol

Any credible report or telemetry signature indicating that Tenant A has observed, modified, or deleted Tenant B data represents an immediate critical security incident.

Under ProcureFlow's security architecture, PostgreSQL Row-Level Security (RLS) is designed to make cross-tenant access mathematically impossible when operating invariants are intact. Therefore, any cross-tenant event indicates an invariant violation in runtime role configuration, table RLS configuration, policy definitions, or transaction context management.

### Immediate Action Checklist
1. **Declare Incident:** Declare a P0 security incident in the incident response management system.
2. **Stop / Isolate Affected Path:**
   - If isolated to a specific microservice or deployment, divert traffic away from the affected node or endpoint immediately.
   - If widespread across runtime database traffic, place the API gateway into maintenance mode to block further data reads/writes while diagnostics execute.
3. **Preserve Volatile Evidence:**
   - Capture live PostgreSQL connection state (`pg_stat_activity`), connection pool state, and system logs BEFORE restarting any processes or containers.
   - **DO NOT** simply reboot or restart the API service: restarting destroys volatile memory and connection state that proves the root cause.

---

## 2. Evidence Collection & Diagnostic Inspection

Run the following diagnostics using administrative (`postgres` or `procureflow_owner`) credentials from a secure bastion:

### A. Inspect Runtime Database Identity
Verify that the active runtime connections are operating strictly as `procureflow_app` and have not been granted superuser, table ownership, or `BYPASSRLS`:

```sql
-- 1. Check runtime role attributes
SELECT rolname, rolsuper, rolinherit, rolcreaterole, rolcreatedb, rolbypassrls
FROM pg_roles
WHERE rolname = 'procureflow_app';
-- Expected: rolsuper = false, rolbypassrls = false

-- 2. Verify active connections datname and usename
SELECT pid, usename, client_addr, application_name, backend_start, query_start, state
FROM pg_stat_activity
WHERE datname = 'procureflow';
-- Invariant: Runtime queries MUST execute under usename = 'procureflow_app'
```

If `rolsuper = true` or `rolbypassrls = true`:
The runtime role has been accidentally granted elevated privileges, bypassing all RLS policies.

### B. Inspect Row-Level Security Status on Tenant Tables
Verify that RLS is both enabled AND forced on all tenant tables:

```sql
SELECT
    c.relname AS table_name,
    c.relrowsecurity AS rls_enabled,
    c.relforcerowsecurity AS rls_forced,
    t.tableowner
FROM pg_class c
JOIN pg_tables t ON t.tablename = c.relname AND t.schemaname = 'public'
WHERE c.relname IN ('suppliers') AND c.relnamespace = 'public'::regnamespace;
```
**Expected Output:**
- `table_name`: `suppliers`
- `rls_enabled`: `true`
- `rls_forced`: `true`
- `tableowner`: `procureflow_owner` (MUST NOT be `procureflow_app`)

If `rls_enabled = false`:
The table has lost its RLS protection (e.g., manual DDL or misapplied migration).
If `tableowner = 'procureflow_app'`:
The table was created under the wrong role, permitting the runtime role to bypass RLS unless `rls_forced = true`.

### C. Inspect Policy Definitions in `pg_policies`
Confirm the tenant isolation policy exists, applies to `procureflow_app`, and contains both `USING` and `WITH CHECK` clauses:

```sql
SELECT
    schemaname,
    tablename,
    policyname,
    roles,
    cmd,
    qual AS using_expression,
    with_check AS with_check_expression
FROM pg_policies
WHERE tablename = 'suppliers';
```
**Expected Invariants:**
- `policyname`: `tenant_isolation_policy`
- `roles`: contains `procureflow_app`
- `cmd`: `ALL`
- `using_expression`: contains `app.current_organization_id`
- `with_check_expression`: contains `app.current_organization_id`

### D. Inspect Tenant Context Configuration & Pool Leakage
Check if session-global settings were accidentally used:

```sql
-- Query the current setting on the active connection
SELECT current_setting('app.current_organization_id', true) AS current_setting;
```
If this query returns a non-empty UUID outside of an active transaction, an application component executed a session-global `SET app.current_organization_id = ...` instead of `SELECT set_config('app.current_organization_id', ..., true)` (`is_local = true`).

---

## 3. Root Cause Categorization & Remediation

| Root Cause Pattern | Mechanism | Remediation |
| :--- | :--- | :--- |
| **Elevated Runtime Privilege** | `procureflow_app` was altered or granted `BYPASSRLS` | `ALTER ROLE procureflow_app NOSUPERUSER NOBYPASSRLS;` |
| **Table Ownership Mismatch** | Table was created by `procureflow_app` instead of `procureflow_owner` | `ALTER TABLE suppliers OWNER TO procureflow_owner;` |
| **RLS Disabled / Not Forced** | RLS was disabled or `FORCE` was omitted | `ALTER TABLE suppliers ENABLE ROW LEVEL SECURITY; ALTER TABLE suppliers FORCE ROW LEVEL SECURITY;` |
| **Session-Global Context Leak** | Application called `SET` instead of transaction-local `set_config` | Hotfix application code to use `runInTenantTransaction`; flush connection pools (`RECONNECT` or restart PgBouncer). |
| **Un-propagated Transaction Client** | Application created transaction but queried using root client | Pass `tx` throughout all downstream service/repository methods. |

---

## 4. Recovery & Verification Protocol

Merely restarting services is strictly prohibited as a remediation. Recovery requires proving the root invariant has been restored:

1. **Apply Corrective DDL/Configuration:**
   - Execute reviewed migration or database script via `procureflow_migrator`.
2. **Flush Connection Pools:**
   - Drain active pool connections to ensure no dirty session state remains:
     ```bash
     # In PgBouncer admin console:
     RECONNECT procureflow;
     ```
3. **Execute Post-Fix Regression Suite:**
   - Run the dedicated database RLS test suite:
     ```bash
     pnpm --filter @procureflow/database exec jest test/supplier-rls.e2e-spec.ts --runInBand
     ```
   - Verify all 8 core proofs: role metadata, policy metadata, missing-context rejection, Tenant A/B read isolation, cross-tenant write rejection, code uniqueness, pool leakage immunity, and transaction concurrency.
4. **Resubmit Canary Traffic:**
   - Route canary traffic with synthetic test tenants and confirm zero leakage before opening public routing.
5. **Post-Incident Review:**
   - Document root cause, timeline, affected tenant organizations, and preventative mitigations in the formal post-incident report.
