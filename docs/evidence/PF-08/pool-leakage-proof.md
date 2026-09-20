# PF-08 Connection-Pool Leakage Proof

## Objective
Prove that the transaction-local setting `app.current_organization_id` does not survive connection reuse in a pooled PostgreSQL client.

## Test Design (`packages/database/test/supplier-rls.e2e-spec.ts` Section G)

1. **Deterministic Single-Connection Pool:**
   A dedicated `DatabaseClient` was instantiated with `poolConfig: { max: 1, min: 1 }`. This guarantees that all consecutive queries execute against the exact same physical PostgreSQL backend process (PID).

2. **Test Sequence:**
   - **Step 1: Tenant A Transaction:**
     `runInTenantTransaction(poolClient, orgAId, async (tx) => tx.supplier.findMany())`
     - Query executes on the pooled connection.
     - `set_config('app.current_organization_id', orgAId, true)` is executed with `is_local = true`.
     - Transaction commits.
     - Sees Tenant A supplier.
   - **Step 2: Uncontexted Query on Same Connection:**
     Immediately after commit, execute `poolClient.prisma.supplier.findMany()` outside of any tenant transaction.
     - Query executes on the exact same physical connection.
     - Returns `[]` (zero rows).
   - **Step 3: Direct Raw Setting Verification:**
     Execute `SELECT current_setting('app.current_organization_id', true) AS setting;` on the same connection.
     - Returns `""` (empty string) / `null`.
     - `NULLIF(current_setting(..., true), '')` in the policy evaluates to `NULL`.
   - **Step 4: Subsequent Tenant B Transaction:**
     `runInTenantTransaction(poolClient, orgBId, async (tx) => tx.supplier.findMany())`
     - Returns only Tenant B supplier. Zero leakage of Tenant A.

## Verification Result
- Single physical connection pool safely returned 0 rows for uncontexted work.
- Setting automatically cleared upon transaction boundary completion.
- Zero connection-pool leakage confirmed.
