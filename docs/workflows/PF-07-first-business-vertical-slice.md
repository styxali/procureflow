# PF-07 — First Business Vertical Slice: Create an Organization

## Outcome
Ship POST /v1/organizations as the first complete business vertical slice.

## Request path
HTTP request -> URI versioning -> DTO validation -> controller -> application service -> repository port -> Prisma adapter -> PostgreSQL constraint -> HTTP response.

## Invariants
- PostgreSQL owns slug uniqueness.
- No check-before-insert.
- No explicit transaction for one insert.
- Domain and application layers remain framework-free.
- Persistence vocabulary does not leak into HTTP.
- Business routes are URI-versioned.
- Health routes remain version-neutral.
- Production and tests use the same configureApplication boundary.

## HTTP contract
- POST /v1/organizations
- valid request -> 201
- invalid request -> 400
- duplicate slug -> 409

## Validation contract
- reject unknown properties
- no implicit coercion
- slug: 3-63 lowercase alphanumeric segments separated by single hyphens
- name: trim first, then 2-200 characters
- hide validation target/value details

## Persistence contract
- Prisma adapter performs one organization.create call.
- Matching slug P2002 becomes OrganizationSlugConflictError.
- Unknown/non-slug persistence failures are rethrown.
- No schema or migration change.

## Proof
- unit architecture and validation tests
- real PostgreSQL HTTP create proof
- sequential duplicate proof
- concurrent duplicate proof: [201, 409] and row count 1
- compiled-process proof
- local ci:quick / ci:deep / pnpm check
- hosted Full before Ready
- Ready PR Quick
- main Quick + Deep after merge

## Excluded
- auth, RLS, tenancy enforcement
- read/update/delete endpoints
- idempotency, audit, events, outbox
- RabbitMQ, Redis, telemetry, OpenAPI, public deployment
