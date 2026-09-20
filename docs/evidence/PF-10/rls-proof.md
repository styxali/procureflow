# PF-10 PostgreSQL Row Level Security Proof

## Verification Strategy
We verify that PostgreSQL Row Level Security remains active, forced, and strictly enforced under the unprivileged `procureflow_app` runtime user.

## Catalog Invariants
Direct inspection of PostgreSQL `pg_class` confirms:
```sql
SELECT relname, relrowsecurity, relforcerowsecurity
FROM pg_class
WHERE relname = 'suppliers';
```
Result:
- `relname`: `suppliers`
- `relrowsecurity`: `true` (RLS enabled)
- `relforcerowsecurity`: `true` (RLS forced even for table owner)

## Runtime Isolation Proof
1. **Unauthenticated / Context-Free Direct Query**:
   Under `procureflow_app`, executing `SELECT * FROM suppliers;` without setting `app.current_organization_id` returns `0` rows, even when rows exist across multiple tenants.
2. **Transaction Scope Hygiene**:
   Executing a transaction with `set_config('app.current_organization_id', org_id, true)` sets transaction-local context. Once the transaction completes (commit or rollback), the connection returned to the pool has `NULL` for `current_setting('app.current_organization_id', true)`.
3. **Defense-in-Depth in Repository**:
   Even with PostgreSQL RLS active, `PrismaSupplierRepository` includes explicit `organizationId` in write payloads (`data.organizationId`) and read filters (`where.organizationId`).
