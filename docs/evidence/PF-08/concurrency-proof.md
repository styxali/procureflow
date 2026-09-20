# PF-08 Transaction Concurrency Proof

## Objective
Prove that concurrent tenant transactions running in parallel against the database do not cross contexts, leak state, or interfere with each other.

## Test Design (`packages/database/test/supplier-rls.e2e-spec.ts` Section H)

1. **Concurrent Tenant Transactions:**
   - Two parallel promises (`taskA` and `taskB`) are launched concurrently via `Promise.all([taskA, taskB])`.
   - `taskA` operates inside Tenant A context (`runInTenantTransaction(appClient, orgAId, ...)`).
   - `taskB` operates inside Tenant B context (`runInTenantTransaction(appClient, orgBId, ...)`).

2. **Interleaved Execution:**
   - Each task performs an initial read (`tx.supplier.findMany()`).
   - Each task pauses for 60ms (`await new Promise((r) => setTimeout(r, 60))`) while holding its active transaction, allowing the other task's queries and context setting to execute simultaneously on another connection.
   - Each task then performs a second read (`tx.supplier.findMany()`).

3. **Results:**
   - `resA.initial`: Contains only Supplier A (`CONC-A`). Count = 1.
   - `resA.second`: Contains only Supplier A (`CONC-A`). Count = 1.
   - `resB.initial`: Contains only Supplier B (`CONC-B`). Count = 1.
   - `resB.second`: Contains only Supplier B (`CONC-B`). Count = 1.

## Conclusion
Transactions maintain isolated, non-crossing context across concurrent execution.
