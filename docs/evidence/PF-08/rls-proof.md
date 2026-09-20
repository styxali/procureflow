# PF-08 Row-Level Security Policy Proof

## Table & Policy Metadata Verification

Verified in `packages/database/test/supplier-rls.e2e-spec.ts` under Sections B, C, D, E, and F:

### 1. Table RLS Flags in `pg_class`
Query:
```sql
SELECT relname, relrowsecurity, relforcerowsecurity
FROM pg_class
WHERE relname = 'suppliers' AND relnamespace = 'public'::regnamespace;
```
Results:
- `relname`: `suppliers`
- `relrowsecurity`: `true` (Row-Level Security ENABLED)
- `relforcerowsecurity`: `true` (Row-Level Security FORCED)

### 2. Policy Invariant in `pg_policies`
Query:
```sql
SELECT schemaname, tablename, policyname, roles, cmd, qual, with_check
FROM pg_policies
WHERE tablename = 'suppliers' AND schemaname = 'public';
```
Results:
- `policyname`: `tenant_isolation_policy`
- `roles`: `{procureflow_app}`
- `cmd`: `ALL` (Applies to SELECT, INSERT, UPDATE, DELETE)
- `qual` (USING): `(organization_id = (NULLIF(current_setting('app.current_organization_id'::text, true), ''::text))::uuid)`
- `with_check` (WITH CHECK): `(organization_id = (NULLIF(current_setting('app.current_organization_id'::text, true), ''::text))::uuid)`

### 3. Missing-Context Execution
- Direct runtime SELECT outside tenant transaction:
  `appClient.prisma.supplier.findMany()` -> `[]` (0 rows returned).
- Direct runtime INSERT without tenant transaction:
  `appClient.prisma.supplier.create(...)` -> Rejected with PostgreSQL RLS violation.

### 4. Tenant A / Tenant B Read Isolation
- Query executed: `tx.supplier.findMany()` (Intentionally omitting `where: { organizationId }`).
- Within Tenant A context: Returns only Tenant A rows (0 Tenant B rows visible).
- Within Tenant B context: Returns only Tenant B rows (0 Tenant A rows visible).

### 5. Cross-Tenant Write Rejection
- INSERT with Tenant B ID inside Tenant A context: Rejected with PostgreSQL RLS policy violation.
- UPDATE of Tenant B row inside Tenant A context: Row is invisible (`updateMany` modifies 0 rows; targeted `update` throws `P2025` record not found).
- DELETE of Tenant B row inside Tenant A context: Row is invisible (`deleteMany` modifies 0 rows; targeted `delete` throws `P2025` record not found).
