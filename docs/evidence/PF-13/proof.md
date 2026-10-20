# PF-13 Proof of Implementation

## Scope and invariant

PF-13 requires optimistic concurrency for supplier updates with strict HTTP preconditions, idempotent replay behavior, tenant-safe authorization boundaries, and audit correctness.

Invariant for `PATCH /v1/organizations/:organizationId/suppliers/:supplierId`:

- Only strong quoted positive integer `If-Match` values are accepted.
- Mutation is atomic in PostgreSQL and predicates on tenant + supplier + expected version.
- Exactly one version increment occurs for one logical update.
- Replay with same key and same fingerprint returns the original response.
- Failure paths do not poison idempotency keys and do not emit update audit events.

## Atomic database strategy (executed code inspection)

Implemented in `apps/api/src/suppliers/infrastructure/prisma-supplier.repository.ts`:

- Update path calls Prisma update with tenant/version predicate:
  - `where: { id, organizationId, version: expectedVersion }`
  - `data: { ..., version: { increment: 1 } }`
- This is a compare-and-swap style mutation (single SQL mutation path).
- `P2025` is mapped inside tenant scope:
  - if supplier exists in same org: stale precondition -> `ConcurrencyConflictError` -> HTTP `412`
  - if supplier does not exist in same org: `SupplierNotFoundError` -> HTTP `404`

## Idempotency and replay behavior (executed tests)

`operation` remains `supplier.update.v1`.

Request fingerprint for update now includes:

- operation
- organizationId
- supplierId
- expectedVersion
- patch with presence semantics (`hasCode`/`hasName` + values)

Behavior proven by E2E in PF-13 section:

- same key + identical request -> replay `200` with identical body and ETag
- same key + different supplier/version/patch -> `409`
- stale/not-found/conflict failure paths do not retain committed idempotency claim

## Authorization and tenant isolation (executed tests)

PATCH contract now includes explicit proofs:

- OWNER can update (`200`, ETag returned)
- MEMBER cannot update (`403`)
- Forged JWT role claims do not grant update authority (still `403`)
- Cross-tenant PATCH denied without existence leak (`404`)
- Absent tenant-visible supplier returns established `404`

## Concurrency proofs (executed tests)

Real concurrent requests are issued via `Promise.all` against Testcontainers PostgreSQL.

- Different keys race (`If-Match: "1"`): outcomes `{200, 412}`
  - final supplier version `2`
  - exactly one `supplier.updated` audit row
  - losing key has no committed idempotency record
- Same key + identical request race: outcomes `{200, 200}`
  - identical body and ETag
  - final supplier version `2`
  - one `supplier.updated` audit row
  - one current idempotency record for the key

## Audit and sensitive-data guarantees (executed tests + inspection)

Successful update emits exactly one audit event:

- `action: supplier.updated`
- `resourceType: supplier`
- metadata contains only:
  - `changedFields`
  - `fromVersion`
  - `toVersion`

Tests verify metadata excludes updated names/codes and other sensitive payload values.

## Security considerations

- Authorization is performed via organization membership/permission resolution, not JWT role claims.
- Cross-tenant requests return anti-enumeration `404`.
- Runtime role remains constrained (`NOSUPERUSER`, `NOBYPASSRLS`).
- RLS expectations remain covered by existing suppliers E2E checks.

## Migration compatibility note

`packages/database/prisma/migrations/20260925000000_add_supplier_version/migration.sql` includes `RESET ROLE`.

If this migration file content differs from what was already applied in an environment, Prisma checksum verification can fail on `migrate deploy`.

Deployment guidance:

- Do not silently rewrite migration history in shared/remote environments.
- If checksum drift exists, create an explicit corrective migration and/or use controlled migration resolution procedures per environment.
- Validate on a staging clone before production rollout.

## Remaining limitations

- Concurrency tests are deterministic at API level, but still subject to runtime scheduling; they validate correctness invariants, not throughput metrics.
- No performance SLA claims are made in PF-13 evidence.
