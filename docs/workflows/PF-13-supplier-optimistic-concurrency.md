# PF-13 — Supplier Update and Optimistic Concurrency

## Outcome
Add authenticated Supplier updates with PostgreSQL-enforced optimistic concurrency while reusing PF-12 idempotency and audit infrastructure.

## Endpoint
`PATCH /v1/organizations/:organizationId/suppliers/:supplierId`

## Preconditions
- `If-Match: "<positive integer version>"` is mandatory.
- missing -> 428
- malformed -> 400
- stale -> 412
- success -> 200 + `ETag: "<new version>"`

## Idempotency
- required UUID-v4 `Idempotency-Key`
- operation `supplier.update.v1`
- exact replay returns the stored 200 response
- changed request under same key returns existing PF-12 409

## Database authority
- Supplier version starts at 1.
- successful compare-and-update increments version exactly once.
- PostgreSQL version predicate arbitrates stale writers.

## Audit
- one `supplier.updated` audit entry per successful logical mutation
- metadata: changedFields + fromVersion + toVersion only
- replay appends nothing

## Concurrency proof
- different keys + same expected version -> {200, 412}
- same key + same request -> {200, 200}, same body, one mutation

## Verification policy
Focused tests while implementing. One final `pnpm check`. No routine `act`.

## Explicitly deferred
- supplier delete/deactivation
- outbox/events/RabbitMQ/inbox/projection
- Redis
- event sourcing
