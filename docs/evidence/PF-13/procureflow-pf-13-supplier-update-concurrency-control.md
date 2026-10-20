# PF-13: Supplier Update with Optimistic Concurrency Control

## Contract summary

- Endpoint: `PATCH /v1/organizations/{organizationId}/suppliers/{supplierId}`
- Required headers:
  - `If-Match` as strong quoted positive integer ETag (example: `"1"`)
  - `Idempotency-Key`

Expected status mapping:

- `428` missing `If-Match`
- `400` malformed/weak/wildcard/multiple/unquoted/invalid `If-Match`
- `412` stale valid precondition
- `404` tenant-visible supplier absent
- `409` idempotency fingerprint conflict or unique supplier code conflict
- `200` success with incremented `version` and `ETag: "<version>"`

## Atomic mutation evidence (code)

`apps/api/src/suppliers/infrastructure/prisma-supplier.repository.ts` performs update with tenant/version predicate and atomic increment in one mutation path:

- predicate: `id`, `organizationId`, `version`
- mutation: `version: { increment: 1 }`

Conflict differentiation is tenant-scoped:

- stale version for existing tenant-visible supplier -> concurrency conflict (`412`)
- supplier absent in tenant scope -> not found (`404`)

## Idempotency and audit evidence

- Operation identifier remains `supplier.update.v1`.
- Fingerprint includes operation + tenant + supplier + expectedVersion + patch presence semantics.
- Same-key exact replay returns identical body/ETag.
- Same-key changed request returns `409`.
- Failed attempts do not commit idempotency claims.

Successful logical update emits exactly one audit event:

- `action: supplier.updated`
- `resourceType: supplier`
- metadata: `changedFields`, `fromVersion`, `toVersion`

No supplier names/codes or patch payload values are persisted in update audit metadata.

## Executed concurrency proofs

From `test/suppliers.e2e-spec.ts` PF-13 section:

- Different keys, same starting version, concurrent requests -> `{200, 412}`
- Same key, identical concurrent requests -> `{200, 200}`

Both verify final supplier version `2` and single committed logical update.
