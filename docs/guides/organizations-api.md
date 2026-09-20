# Organizations API Guide

This guide documents the Organization domain API exposed by ProcureFlow (`@procureflow/api`), covering endpoint specifications, validation rules, concurrency guarantees, and architectural invariants.

---

## 1. Overview and Architecture

The Organization domain provides multi-tenant identity and tenant boundary foundations for ProcureFlow. `POST /v1/organizations` is the first business vertical slice, implemented across clean architectural boundaries:

```
HTTP Request: POST /v1/organizations
  │
  ├── 1. Routing & URI Versioning (/v1)
  ├── 2. Global ValidationPipe (whitelist, forbidNonWhitelisted, regex validation)
  ├── 3. OrganizationsController (Presentation: maps DTO -> Application Service)
  ├── 4. CreateOrganizationService (Application: coordinates use case)
  ├── 5. OrganizationRepository Port (Application Interface)
  ├── 6. PrismaOrganizationRepository (Infrastructure: executes atomic INSERT)
  └── 7. PostgreSQL 18 Engine (Database: enforces organizations_slug_key constraint)
```

### Key Architectural Invariants
- **Domain & Application Purity:** Zero framework (`@nestjs/*`) or ORM (`@prisma/*`) dependencies in business domain logic.
- **Statement Atomicity:** Single direct `INSERT` statement. No check-then-act (`findUnique`/`findFirst`) or upsert patterns.
- **Database-Enforced Uniqueness:** Concurrency safety is guaranteed by PostgreSQL's unique constraint (`organizations_slug_key`).
- **URI Versioning:** Business endpoints are prefixed with `/v1/`. Health probes (`/health/live`, `/health/ready`) remain unversioned and version-neutral.

---

## 2. Endpoint Specification

### `POST /v1/organizations`

Creates a new organization tenant.

#### Headers
| Header | Value | Required | Description |
|---|---|---|---|
| `Content-Type` | `application/json` | Yes | Request payload format |

#### Request Payload
| Field | Type | Required | Constraints | Description |
|---|---|---|---|---|
| `name` | `string` | Yes | 2–200 characters | Organization display name. Whitespace is automatically trimmed. |
| `slug` | `string` | Yes | 2–63 characters | Unique URL slug. Must match `^[a-z0-9]+(?:-[a-z0-9]+)*$`. Lowercase alphanumeric and hyphens only; no consecutive, leading, or trailing hyphens. |

> **Note:** Any additional properties in the request payload are rejected with HTTP 400 Bad Request by the global `ValidationPipe` (`forbidNonWhitelisted: true`).

#### Example Request
```http
POST /v1/organizations HTTP/1.1
Host: api.procureflow.local
Content-Type: application/json

{
  "name": "Acme Industrial Corp",
  "slug": "acme-industrial"
}
```

---

## 3. Responses

### A. Success: `201 Created`

Returned when the organization is successfully created and persisted.

```http
HTTP/1.1 201 Created
Content-Type: application/json; charset=utf-8

{
  "id": "0194689b-8bf2-7201-92cb-0d3a778c1879",
  "slug": "acme-industrial",
  "name": "Acme Industrial Corp",
  "createdAt": "2026-09-20T14:30:00.000Z",
  "updatedAt": "2026-09-20T14:30:00.000Z"
}
```

#### Response Properties
- `id`: Native PostgreSQL 18 `UUIDv7` primary key (time-ordered).
- `slug`: Confirmed unique organization slug.
- `name`: Sanitized organization display name.
- `createdAt`: ISO 8601 timestamp in UTC.
- `updatedAt`: ISO 8601 timestamp in UTC.

---

### B. Validation Error: `400 Bad Request`

Returned when input validation fails.

#### Scenarios:
1. **Unknown/Forbidden Property:**
```json
{
  "statusCode": 400,
  "message": ["property injectedField should not exist"],
  "error": "Bad Request"
}
```

2. **Invalid Slug Format (e.g. uppercase, trailing hyphen, special characters):**
```json
{
  "statusCode": 400,
  "message": [
    "slug must contain only lowercase alphanumeric characters and single hyphens between words"
  ],
  "error": "Bad Request"
}
```

3. **Name Too Short or Whitespace-Only:**
```json
{
  "statusCode": 400,
  "message": [
    "name must be longer than or equal to 2 characters"
  ],
  "error": "Bad Request"
}
```

---

### C. Conflict Error: `409 Conflict`

Returned when an organization with the specified slug already exists.

```http
HTTP/1.1 409 Conflict
Content-Type: application/json; charset=utf-8

{
  "statusCode": 409,
  "message": "Organization with slug \"acme-industrial\" already exists.",
  "error": "Conflict"
}
```

---

## 4. Concurrency and Constraint Authority

In high-throughput distributed systems, pre-checking existence via `SELECT` queries before `INSERT` introduces a classic Time-of-Check to Time-of-Use (TOCTOU) race condition:

```
Thread A: SELECT count(*) WHERE slug = 'acme' -> 0
Thread B: SELECT count(*) WHERE slug = 'acme' -> 0
Thread A: INSERT INTO organizations (slug) VALUES ('acme') -> SUCCESS
Thread B: INSERT INTO organizations (slug) VALUES ('acme') -> CRASH (Uncaught constraint error)
```

ProcureFlow avoids this anti-pattern entirely:
1. The persistence adapter executes an immediate atomic `INSERT INTO organizations`.
2. PostgreSQL's unique index (`CREATE UNIQUE INDEX organizations_slug_key ON organizations(slug)`) enforces uniqueness at the database engine level.
3. If a conflict occurs, PostgreSQL raises a `unique_violation` (`23505`), surfaced by Prisma as error code `P2002`.
4. The persistence adapter inspects the structured constraint metadata (`organizations_slug_key` or `slug` target) and converts the error into a domain-level `OrganizationSlugConflictError`.
5. The presentation controller catches this domain error and responds with a sanitized HTTP 409 Conflict.

---

## 5. cURL Reference

### Valid Creation
```bash
curl -i -X POST http://localhost:3000/v1/organizations \
  -H "Content-Type: application/json" \
  -d '{"name": "Stark Industries", "slug": "stark-industries"}'
```

### Duplicate Slug (Conflict)
```bash
curl -i -X POST http://localhost:3000/v1/organizations \
  -H "Content-Type: application/json" \
  -d '{"name": "Stark Industries Alternate", "slug": "stark-industries"}'
```

### Invalid Property Rejection
```bash
curl -i -X POST http://localhost:3000/v1/organizations \
  -H "Content-Type: application/json" \
  -d '{"name": "Wayne Enterprises", "slug": "wayne-enterprises", "admin": true}'
```
