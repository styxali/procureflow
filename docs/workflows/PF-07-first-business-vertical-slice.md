# PF-07 — First Business Vertical Slice: Organization Creation

## Outcome
Implement the first complete business vertical slice for ProcureFlow: Organization Creation (`POST /v1/organizations`), adhering to strict hexagonal architecture, statement atomicity, database-enforced uniqueness, and global URI versioning.

## Invariants
- **Layer Decoupling:** Domain and application layers are pure TypeScript with zero imports from `@nestjs/*`, `@prisma/*`, or `@procureflow/database`.
- **Inverted Persistence:** Application service depends on `OrganizationRepository` port interface and `ORGANIZATION_REPOSITORY` symbol token.
- **Direct Persistence Injection:** `PrismaOrganizationRepository` injects `DATABASE_CLIENT` directly. `DatabaseModule` exports `DATABASE_CLIENT` specifically for infrastructure persistence adapters.
- **Statement Atomicity:** Exactly one direct creation attempt (`prisma.organization.create`). Zero pre-read queries (`findUnique`, `findFirst`, `count`), zero upserts, and zero application transactions.
- **PostgreSQL Constraint Authority:** Slug uniqueness is enforced by the database index `organizations_slug_key`.
- **Structured Error Translation:** Prisma `P2002` violations are mapped to domain-level `OrganizationSlugConflictError` using structured metadata without human-readable string parsing.
- **URI Versioning:** Business routes are versioned under `/v1/`. Health probes (`/health/live`, `/health/ready`) remain unversioned and version-neutral.
- **Strict Validation:** Global `ValidationPipe` configured with `whitelist: true`, `forbidNonWhitelisted: true`, `forbidUnknownValues: true`, and `stopAtFirstError: false`.
- **Zero Schema Changes:** Uses existing PF-05 database migration history and schema unmodified.

## Included
- Domain entity `Organization` and domain error `OrganizationSlugConflictError`
- Application port `OrganizationRepository` and use-case service `CreateOrganizationService`
- Infrastructure adapter `PrismaOrganizationRepository` injecting `DATABASE_CLIENT`
- Presentation DTOs `CreateOrganizationDto` and `OrganizationResponseDto`
- Presentation controller `OrganizationsController` mapped to `POST /v1/organizations`
- Shared application configuration boundary `configureApplication()`
- Version-neutral decoration on `HealthController`
- Comprehensive unit tests across domain, application, infrastructure, and presentation
- Real PostgreSQL 18 Testcontainers integration tests verifying happy path, sequential/concurrent conflicts, validation errors, and version routing
- Compiled process smoke test verification
- ADR-0007, API guide, repository governance rules, and complete evidence suite

## Excluded
- Read, update, delete, and list endpoints
- Authentication, authorization, and tenant membership
- Row-Level Security (RLS) policies
- Message brokers (RabbitMQ) and caches (Redis)
- Telemetry, tracing, and metrics instrumentation
- Production deployment manifests

## Required Gates
- `pnpm repo:check`
- `pnpm format:check`
- `pnpm lint`
- `pnpm typecheck`
- `pnpm test:coverage` (100% threshold)
- `pnpm test:smoke:api`
- `pnpm ci:quick`
- `pnpm ci:deep`
- `pnpm check`

---

## Architecture Summary

```
HTTP POST /v1/organizations
  │
  ▼
[ Presentation Layer ] (apps/api/src/organizations/presentation)
  - OrganizationsController (@Controller({ path: 'organizations', version: '1' }))
  - CreateOrganizationDto (whitespace trimming, slug regex, string length)
  - OrganizationResponseDto (toOrganizationResponse serializer)
  │
  ▼
[ Application Layer ] (apps/api/src/organizations/application)
  - CreateOrganizationService (coordinates creation use-case)
  - OrganizationRepository Port (Symbol token ORGANIZATION_REPOSITORY)
  │
  ▼
[ Infrastructure Layer ] (apps/api/src/organizations/infrastructure)
  - PrismaOrganizationRepository (implements OrganizationRepository)
  - Injects DATABASE_CLIENT: PrismaClient directly
  - Maps P2002 organizations_slug_key -> OrganizationSlugConflictError
  │
  ▼
[ Database Engine ] (PostgreSQL 18)
  - Table: organizations
  - Constraints: organizations_pkey (UUIDv7), organizations_slug_key (UNIQUE slug)
```
