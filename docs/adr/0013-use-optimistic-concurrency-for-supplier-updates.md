# ADR 0013: Use Optimistic Concurrency for Supplier Updates

## Status

Accepted

## Context

Supplier updates must prevent lost updates in multi-actor flows while preserving tenant isolation, replay safety, and auditable mutation history.

PF-13 extends the PF-12 idempotent mutation foundation for supplier PATCH updates.

## Decision

Use optimistic concurrency with strict HTTP preconditions and atomic compare-and-swap update semantics.

### HTTP contract

- Endpoint: `PATCH /v1/organizations/{organizationId}/suppliers/{supplierId}`
- Required headers:
  - `If-Match` (strong quoted positive integer ETag)
  - `Idempotency-Key`
- Status behavior:
  - missing `If-Match` -> `428`
  - malformed/weak/wildcard/multi/unquoted/invalid numeric `If-Match` -> `400`
  - stale valid `If-Match` -> `412`
  - tenant-visible absent supplier -> `404`
  - success -> `200` with body version incremented and `ETag: "<version>"`

### Database mutation strategy

In one transaction, perform supplier update with a tenant/version predicate and atomic increment.

- predicate includes: `organizationId`, `supplierId`, `expectedVersion`
- mutation increments `version` exactly once per successful logical update

### Idempotency strategy

Reuse PF-12 idempotency records with operation key `supplier.update.v1`.

Update request fingerprint includes:

- operation
- organizationId
- supplierId
- expectedVersion
- PATCH presence semantics and values

Effects:

- same key + same fingerprint -> exact replay
- same key + changed fingerprint -> `409`
- failed claims are rolled back (no key poisoning)

### Audit strategy

Emit exactly one `supplier.updated` audit event per successful logical update.

Audit metadata is limited to:

- `changedFields`
- `fromVersion`
- `toVersion`

Do not persist PATCH payload snapshots or sensitive data in metadata.

### Authorization and tenant isolation

Authorization is based on resolved organization membership and permission, not JWT role claims alone.

Cross-tenant requests remain non-enumerating (`404`) and do not reveal resource existence.

## Consequences

### Positive

- Lost updates prevented without pessimistic locking.
- Replay behavior remains deterministic and scoped.
- Audit trail captures mutation intent while minimizing sensitive data exposure.
- Tenant isolation and anti-enumeration boundaries remain intact.

### Trade-offs

- Clients must handle `412` by refetching and retrying with fresh ETag.
- Strict precondition parsing may reject previously tolerated malformed headers.

## Migration note

The supplier-version migration (`20260925000000_add_supplier_version`) now includes balanced role handling (`SET ROLE` / `RESET ROLE`).

If migration text differs from already-applied history in an environment, Prisma checksum validation can fail. Treat this as deployment hygiene work; do not silently rewrite applied migration history in shared environments.
