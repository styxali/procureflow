# PF-10 Supplier Conflict and Uniqueness Proof

## Design Invariant
Uniqueness is scoped per tenant: `(organization_id, code)`.
- Re-using the same `code` within the same organization must fail with HTTP 409.
- Re-using the same `code` across distinct organizations must succeed independently.
- Error translation must precisely distinguish unique index violations from foreign key errors, connection issues, or other constraint violations.

## Verification Evidence
1. **Intra-Tenant Duplicate Rejection**:
   - Alice creates `acme-industrial` in Org A -> HTTP 201 Created.
   - Alice attempts to create `acme-industrial` in Org A again -> HTTP 409 Conflict:
     ```json
     {
       "statusCode": 409,
       "error": "Conflict",
       "message": "Supplier code already exists."
     }
     ```
   - Direct database inspection confirms only 1 row exists with that code in Org A.
2. **Inter-Tenant Code Coexistence**:
   - Bob creates `acme-industrial` in Org B -> HTTP 201 Created.
   - Both rows coexist peacefully in the database under their respective `organization_id` values.
3. **P2002 Target Precision**:
   - In `PrismaSupplierRepository`, the catch block verifies:
     ```ts
     const meta = (error as { meta?: { target?: string[] | string } }).meta;
     const target = meta?.target;
     const isSupplierUniqueConflict =
       (Array.isArray(target) && (target.includes("code") || target.includes("suppliers_organization_code_key"))) ||
       (typeof target === "string" && target.includes("suppliers_organization_code_key"));
     ```
   - Unrelated P2002 errors or other database errors are rethrown without translation.
