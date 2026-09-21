# PF-12 — Atomic HTTP Idempotency and Audit Trail

## Outcome
Make authenticated Supplier creation safely retryable and atomically auditable.

## Protected mutation
`POST /v1/organizations/:organizationId/suppliers` only.

## Transaction boundary
authenticated user -> membership -> supplier:create permission -> tenant context -> idempotency claim -> Supplier insert -> audit append -> response persistence -> commit

## Idempotency semantics
- required UUID v4 `Idempotency-Key`
- scope: organization + internal actor + `supplier.create.v1` + key hash
- plaintext key never persisted
- deterministic SHA-256 request fingerprint
- same request replays exact response
- changed request under same key returns 409
- concurrent identical requests execute once
- 24-hour retention; expired keys may be reclaimed while audit evidence remains durable
- committed IN_PROGRESS is an integrity defect, not automatic re-execution

## Audit semantics
- append exactly one `supplier.created` row for one successful logical mutation
- link organization, actor, resource, and idempotency record
- minimal metadata only
- restricted runtime may not update/delete audit evidence

## Security invariants
- replay never bypasses JWT, internal identity, membership, permission, tenant context, or RLS
- both new tables use forced RLS
- no plaintext idempotency keys, bearer tokens, or full request bodies in durable audit data

## Verification policy
Focused tests while implementing. One final `pnpm check`. No routine `act` unless CI workflow files themselves change.

## Excluded
- retrofit of other mutations
- audit HTTP read APIs
- cleanup worker
- outbox/events/message broker
