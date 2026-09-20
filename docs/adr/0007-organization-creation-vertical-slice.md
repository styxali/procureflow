# ADR-0007: First Business Vertical Slice: Organization Creation

* **Status:** Accepted
* **Date:** 2026-09-20
* **Decision owner:** Ali (@styxali)

---

## 1. Context and Problem Statement

ProcureFlow established a high-performance PostgreSQL 18 persistence package (PF-05) and integrated it into the NestJS API runtime with segregated liveness and readiness probes (PF-06). However, the application has lacked business domain capabilities and consumer-facing endpoints.

The first business vertical slice requires implementing Organization Creation via `POST /v1/organizations`. This capability must establish the architectural precedent for all future business domain features in ProcureFlow, satisfying:

1. **Strict Architectural Layering:** Domain models and application use cases must remain independent of frameworks (NestJS) and ORM/driver abstractions (Prisma).
2. **API Versioning:** Business endpoints must be explicitly versioned via URI routing (e.g., `/v1/organizations`), while operational health endpoints (`/health/live`, `/health/ready`) must remain unversioned and version-neutral.
3. **PostgreSQL Constraint Authority:** Slugs must be globally unique. To prevent race conditions, the system must not use "check-then-act" queries (`findUnique`, `findFirst`, or `count`) or generic upserts. Uniqueness must be enforced by PostgreSQL's unique constraint (`organizations_slug_key`) via statement atomicity.
4. **Direct Infrastructure Persistence Adapter:** The persistence adapter must inject `DATABASE_CLIENT` directly rather than routing queries through `DatabaseService` as a generic persistence gateway.
5. **Deterministic Error Translation:** Unique constraint violations must be identified through structured engine metadata without string-matching localized error messages, and mapped to domain-specific errors.
6. **Strict Input Sanitization:** Payloads must undergo thorough validation and stripping of unknown properties to prevent parameter tampering.

---

## 2. Decision Drivers

1. **Clean / Hexagonal Architecture:**
   - Domain logic and application use-case contracts must have zero dependencies on `@nestjs/*`, `@prisma/*`, or `@procureflow/database`.
   - Persistence dependencies must be inverted: application use cases depend on abstract repository ports (`ORGANIZATION_REPOSITORY`), and infrastructure provides concrete adapters (`PrismaOrganizationRepository`).
2. **PostgreSQL Statement Atomicity & Concurrency Safety:**
   - Under high concurrency, check-then-act logic (`if (!exists) insert`) results in race conditions.
   - The persistence adapter must execute a single atomic `INSERT` statement (`prisma.organization.create`) and rely on PostgreSQL's unique index constraint (`organizations_slug_key`).
3. **Clean Injection of Persistence Client:**
   - `DatabaseModule` must export `DATABASE_CLIENT` (resolving `PrismaClient`) specifically for infrastructure persistence adapters.
   - Domain, application, and presentation layers must never consume `DATABASE_CLIENT` or `@procureflow/database`.
4. **Structured Error Handling:**
   - Prisma 7 with driver adapters emits structured metadata: `meta.driverAdapterError.cause.constraint.index` for driver adapter violations and `meta.target` for standard engine violations.
   - The persistence adapter must inspect these structured properties without parsing human-readable error text.
5. **Centralized Application Configuration:**
   - `configureApplication()` must establish a single shared configuration boundary for URI versioning (`VersioningType.URI`) and global `ValidationPipe` (`whitelist: true`, `forbidNonWhitelisted: true`, `forbidUnknownValues: true`, `stopAtFirstError: false`).
   - Server lifecycle ownership (`enableShutdownHooks()`) remains in `main.ts` as established in PF-06.

---

## 3. Decision

We implement Organization Creation across four strictly decoupled architectural layers:

```
HTTP Request
  │
  ▼
[ Presentation Layer ] (apps/api/src/organizations/presentation)
  - OrganizationsController (@Controller({ path: 'organizations', version: '1' }))
  - CreateOrganizationDto (class-validator, whitespace trimming, slug regex)
  - OrganizationResponseDto (toOrganizationResponse serializer)
  │  calls
  ▼
[ Application Layer ] (apps/api/src/organizations/application)
  - CreateOrganizationService (Plain TypeScript use-case class)
  - OrganizationRepository (Interface port + ORGANIZATION_REPOSITORY Symbol token)
  │  calls port
  ▼
[ Infrastructure Layer ] (apps/api/src/organizations/infrastructure)
  - PrismaOrganizationRepository (Implements OrganizationRepository)
  - Injects DATABASE_CLIENT (PrismaClient) directly
  - Maps P2002 organizations_slug_key -> OrganizationSlugConflictError
  │  executes atomic INSERT
  ▼
[ PostgreSQL 18 Database ]
  - Table: organizations
  - Constraints: organizations_pkey (UUIDv7), organizations_slug_key (UNIQUE slug)
```

### A. Domain Layer (`apps/api/src/organizations/domain`)
- `Organization`: Immutable domain entity holding `id` (UUIDv7), `name` (string), `slug` (string), `createdAt` (Date), `updatedAt` (Date). Zero framework imports.
- `OrganizationSlugConflictError`: Domain-specific conflict error indicating that an organization with the specified slug already exists.

### B. Application Layer (`apps/api/src/organizations/application`)
- `OrganizationRepository`: TypeScript interface defining `create(data: { name: string; slug: string }): Promise<Organization>`.
- `ORGANIZATION_REPOSITORY`: Injection token `Symbol("ORGANIZATION_REPOSITORY")`.
- `CreateOrganizationService`: Application use-case coordinating organization creation via `OrganizationRepository.create()`. Zero framework annotations or database knowledge.

### C. Infrastructure Layer (`apps/api/src/organizations/infrastructure`)
- `PrismaOrganizationRepository`: Implements `OrganizationRepository`.
- Injects `@Inject(DATABASE_CLIENT) private readonly prisma: PrismaClient`.
- Executes single direct `this.prisma.organization.create(...)`.
- Catches `PrismaClientKnownRequestError` with code `P2002`.
- Validates that the constraint violation targets `slug` via:
  - `meta.driverAdapterError.cause.constraint.index === "organizations_slug_key"` (Prisma 7 driver adapter mode)
  - `meta.target` array containing `"slug"` (Prisma standard engine mode)
- Throws `OrganizationSlugConflictError(slug)`. Re-throws any unrelated errors.

### D. Presentation Layer (`apps/api/src/organizations/presentation`)
- `CreateOrganizationDto`:
  - `name`: `@IsString()`, `@IsNotEmpty()`, `@Transform` trimming leading/trailing whitespace, `@Length(2, 200)`.
  - `slug`: `@IsString()`, `@IsNotEmpty()`, `@Transform` trimming whitespace, `@Length(2, 63)`, `@Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)`.
- `OrganizationsController`:
  - Decorated with `@Controller({ path: "organizations", version: "1" })`.
  - Handles `POST /v1/organizations` with `@HttpCode(HttpStatus.CREATED)`.
  - Catches `OrganizationSlugConflictError` and throws NestJS `ConflictException` (`HTTP 409`) with a sanitized, user-friendly message.
  - Returns `OrganizationResponseDto` containing serialized ISO 8601 strings for timestamps.

### E. Configuration & Versioning (`apps/api/src/configure-application.ts`)
- Configures URI versioning:
  ```typescript
  app.enableVersioning({
    type: VersioningType.URI,
  });
  ```
- Configures global `ValidationPipe`:
  ```typescript
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      forbidUnknownValues: true,
      stopAtFirstError: false,
      transform: true,
      enableImplicitConversion: false,
      validationError: { target: false, value: false },
    }),
  );
  ```
- `HealthController` decorated with `version: VERSION_NEUTRAL`, maintaining operational accessibility at `/health/live` and `/health/ready` without URI version prefixes.

---

## 4. Consequences

### Positive
- **Architectural Purity:** Business logic is entirely isolated from external libraries, frameworks, and storage implementations. Domain and application logic can be unit-tested without mocks of complex framework classes.
- **Race-Condition Free:** Uniqueness relies directly on PostgreSQL engine-level uniqueness invariants. Concurrency tests prove that parallel requests with identical slugs result in exactly one insertion and deterministic 409 responses for conflicts.
- **Strict Payload Safety:** Whitelisting and unknown property rejection block mass-assignment vulnerabilities.
- **Isolated Lifecycle and Infrastructure:** `DATABASE_CLIENT` is injected only where needed (infrastructure repository adapter), avoiding leaky generic abstractions.
- **API Stability:** URI versioning (`/v1/...`) allows future iterations without disrupting health probes or existing routing contracts.

### Negative / Trade-offs
- **Explicit Boilerplate:** Clean architecture requires separate entity, repository port, application service, infrastructure adapter, DTO, and controller classes for a single endpoint.
- **Driver Adapter Metadata Nuance:** Prisma 7 with `@prisma/adapter-pg` places constraint names in `driverAdapterError.cause.constraint.index` rather than `meta.target`. The adapter must check both paths to guarantee cross-environment compatibility.
