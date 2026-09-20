# PF-07 Implementation Notes — Organization Creation Vertical Slice

This document details the architectural implementation, design choices, and structural mechanics of implementing ProcureFlow's first business vertical slice: Organization Creation (`POST /v1/organizations`).

---

## 1. Architectural Topology

```
apps/api/src/
├── configure-application.ts      # Shared application configuration boundary (URI versioning + ValidationPipe)
├── main.ts                       # Entrypoint (calls configureApplication, owns enableShutdownHooks)
├── app.module.ts                 # Root module registering DatabaseModule, HealthModule, OrganizationsModule
├── database/
│   ├── database.tokens.ts        # Exports DATABASE_CLIENT and DATABASE_CONFIG symbols
│   ├── database.module.ts        # Provides and exports DATABASE_CLIENT: PrismaClient
│   └── database.service.ts       # Owns DatabaseClient lifecycle, ping, and shutdown
├── health/
│   ├── health.controller.ts      # Marked with version: VERSION_NEUTRAL (/health/live, /health/ready)
│   └── ...
└── organizations/
    ├── organizations.module.ts   # Wires presentation, application, and infrastructure providers
    ├── domain/
    │   ├── organization.entity.ts                # Pure TypeScript domain entity (UUIDv7, timestamps)
    │   └── organization-slug-conflict.error.ts   # Pure TypeScript domain conflict error
    ├── application/
    │   ├── organization.repository.ts            # Repository port interface & ORGANIZATION_REPOSITORY symbol
    │   └── create-organization.service.ts        # Application use-case coordinating creation
    ├── infrastructure/
    │   └── prisma-organization.repository.ts     # Persistence adapter injecting DATABASE_CLIENT directly
    └── presentation/
        ├── create-organization.dto.ts            # Validation rules, whitespace trimming, slug regex
        ├── organization-response.dto.ts          # Response serialization (ISO timestamps)
        └── organizations.controller.ts           # Controller mapped to POST /v1/organizations
```

---

## 2. Core Invariant Implementations

### A. Strict Hexagonal Decoupling
- **Domain Layer:** Pure TypeScript classes/types with zero dependencies on NestJS, Prisma, or the database driver. The domain entity `Organization` encapsulates the organization attributes. `OrganizationSlugConflictError` represents the domain business failure of attempting to register an existing slug.
- **Application Layer:** `CreateOrganizationService` coordinates the creation use case by calling `OrganizationRepository.create()`. It has zero framework annotations or persistence details. The persistence contract is defined by the `OrganizationRepository` interface and bound via `ORGANIZATION_REPOSITORY` symbol token.
- **Infrastructure Layer:** `PrismaOrganizationRepository` implements `OrganizationRepository`. It translates domain data into Prisma calls and translates database-specific errors into domain errors.
- **Presentation Layer:** `OrganizationsController` accepts HTTP requests, invokes `CreateOrganizationService`, maps domain errors (`OrganizationSlugConflictError`) to HTTP 409 `ConflictException`, and formats the HTTP response via `toOrganizationResponse`.

### B. Restored Canonical Provider Dependency Graph
- `databaseClientProvider` factory creates the single actual `PrismaClient` instance with lazy connection semantics via `createDatabaseClient()`.
- `DatabaseModule` provisions and exports `DATABASE_CLIENT: PrismaClient` and `DatabaseService`.
- `PrismaOrganizationRepository` injects `@Inject(DATABASE_CLIENT) private readonly client: PrismaClient` directly without generic gateway mediation.
- `DatabaseService` injects `@Inject(DATABASE_CLIENT)` and acts as the sole lifecycle disconnect owner (`close()`, `onApplicationShutdown()`, `onModuleDestroy()`).
- Zero Proxy objects or lifecycle hook interception mechanisms exist. Single instance identity is preserved across all consumers in the Nest application context.

### C. Statement Atomicity and PostgreSQL Constraint Authority
- The persistence adapter does not perform check-then-act operations (`findUnique`, `findFirst`, or `count`) prior to inserting. Check-then-act logic suffers from concurrency race conditions under parallel requests.
- The persistence adapter executes a single atomic `this.prisma.organization.create({ data: { name, slug } })`.
- Slug uniqueness is strictly enforced by PostgreSQL's unique index `organizations_slug_key`.
- No application-level transactions (`$transaction`) or upsert mechanisms are used; statement atomicity guarantees data integrity.

### D. Structured Constraint Violation Mapping
- When PostgreSQL rejects an insert due to duplicate slug, Prisma raises `PrismaClientKnownRequestError` with code `P2002`.
- In Prisma 7 with `@prisma/adapter-pg`, driver adapter error details are located in `error.meta.driverAdapterError.cause.constraint.index`.
- In standard Prisma engine mode, violated field targets are located in `error.meta.target`.
- The persistence adapter checks both structured properties (`constraint.index === "organizations_slug_key"` and `target.includes("slug")`) without parsing human-readable error messages.
- Any matching violation is converted to `OrganizationSlugConflictError`. Unrelated errors are re-thrown unmodified.

### E. Centralized Application Configuration
- `configureApplication(app: INestApplication): void` establishes the application-wide configuration in `apps/api/src/configure-application.ts`.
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
- `configureApplication()` owns only URI versioning and ValidationPipe. Lifecycle management (`enableShutdownHooks()`) remains owned by `main.ts` as established in PF-06.

### F. API Routing and Versioning Policy
- Business endpoints are versioned with URI prefixes (e.g., `POST /v1/organizations`).
- Unversioned requests (e.g., `POST /organizations`) return HTTP 404 Not Found.
- Operational health probes (`/health/live`, `/health/ready`) are decorated with `@Controller({ path: "health", version: VERSION_NEUTRAL })`, preserving their unversioned operational contracts. Calling `/v1/health/live` returns HTTP 404 Not Found.

---

## 3. Dependency Management

The following libraries were pinned with exact versions in `apps/api/package.json`:
- `class-validator`: `0.15.1`
- `class-transformer`: `0.5.1`

Both libraries are standard NestJS validation dependencies and do not introduce runtime drift or unvetted transient dependencies.
