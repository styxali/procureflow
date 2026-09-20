# PF-10 Known Scope Boundaries and Limitations

The following items are intentionally excluded from the PF-10 vertical slice to preserve architectural simplicity and minimize surface area:

1. **Supplier Mutation & Deletion**:
   - `PUT /v1/organizations/:organizationId/suppliers/:supplierId`, `PATCH`, and `DELETE` endpoints are out of scope.
   - Keyset cursor stability relies on immutable supplier codes for this slice.
2. **Fine-Grained Role-Based Access Control (RBAC)**:
   - Both `OWNER` and `MEMBER` roles can create and list suppliers.
   - Read-only roles or granular permissions (e.g., `SUPPLIER_CREATE`, `SUPPLIER_READ`) are deferred to future authorization slices.
3. **Supplier Full-Text Search and Complex Filtering**:
   - Only keyset pagination by `code ASC` is supported.
   - Text search, status filtering, and tag filtering are out of scope.
4. **Audit Logging & Transactional Outbox**:
   - Event emission and outbox publishing for supplier creation are not part of PF-10.
5. **Client-Side Idempotency Keys**:
   - Idempotency via `Idempotency-Key` headers is not implemented in this slice; duplicate creates fail deterministically with HTTP 409 based on code uniqueness.
