# PF-09 Atomicity and Rollback Proof

## Invariants Verified

1. **Atomic Creation Requirement:**
   - Organization creation involves multiple database writes:
     1. Setting transaction-local auth context
     2. Upserting internal User
     3. Inserting Organization row
     4. Inserting OrganizationMembership row
   - These writes must execute within a single Prisma interactive transaction.

2. **Rollback Drill:**
   - In `oidc-authentication.e2e-spec.ts` test 21, a controlled failure was forced during the membership creation step (simulating an invalid foreign key or constraint failure).
   - Execution observations:
     - The organization insert was rolled back by PostgreSQL.
     - The membership insert was rolled back.
     - Verification with `findUnique` on the organization slug confirmed that no partially-created organization record remained in PostgreSQL.
   - Result: Organizations cannot exist in an unowned or orphaned state.
