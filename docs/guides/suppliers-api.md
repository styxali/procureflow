# Supplier Management API Guide

## Overview

The Supplier API enables authenticated tenant members to create and list suppliers within their organization. All operations require valid OIDC bearer authentication, enforce organization membership authorization before establishing tenant database context, and operate under PostgreSQL 18 Row-Level Security (RLS).

---

## Authentication

All endpoints require an HTTP `Authorization` header containing a valid OIDC bearer token signed with RS256:

```http
Authorization: Bearer <access_token>
```

Tokens are verified against the configured OIDC JWKS endpoint. The token claims (`iss`, `sub`, `aud`, `exp`) must match the platform's authentication configuration.

---

## Endpoints

### 1. Create Supplier

Creates a new supplier within the specified organization.

* **Method:** `POST`
* **Path:** `/v1/organizations/:organizationId/suppliers`
* **Headers:**
  * `Authorization: Bearer <token>`
  * `Content-Type: application/json`

#### Request Parameters

* `organizationId` (path parameter, required): PostgreSQL UUIDv7 identifier of the organization.

#### Request Body

```json
{
  "code": "acme-industrial",
  "name": "ACME Industrial Corp"
}
```

##### Field Constraints
* `code` (string, required):
  * Length: 2 to 63 characters.
  * Format: Lowercase ASCII letters (`a-z`) and digits (`0-9`) separated by single hyphens (`-`).
  * Hyphen rules: No leading hyphen, no trailing hyphen, no consecutive hyphens.
  * Validation note: Input is validated strictly as received. Uppercase characters are rejected (not silently converted).
* `name` (string, required):
  * Length after trimming: 2 to 200 characters.
  * Whitespace: Trimmed automatically before validation and persistence.

#### Response (HTTP 201 Created)

```json
{
  "id": "0191eb5a-3c22-7901-8fb5-03716d123456",
  "organizationId": "0191eb5a-3c22-7901-8fb5-03716d654321",
  "code": "acme-industrial",
  "name": "ACME Industrial Corp",
  "createdAt": "2026-09-22T10:00:00.000Z",
  "updatedAt": "2026-09-22T10:00:00.000Z"
}
```

---

### 2. List Suppliers

Retrieves a paginated list of suppliers belonging to the organization, sorted in ascending alphabetical order by `code`.

* **Method:** `GET`
* **Path:** `/v1/organizations/:organizationId/suppliers`
* **Query Parameters:**
  * `limit` (integer, optional): Maximum number of suppliers to return. Minimum: `1`, Maximum: `100`, Default: `20`.
  * `cursor` (string, optional): Opaque Base64URL pagination cursor indicating the offset for the next page.
* **Headers:**
  * `Authorization: Bearer <token>`

#### Response (HTTP 200 OK)

```json
{
  "items": [
    {
      "id": "0191eb5a-3c22-7901-8fb5-03716d123456",
      "organizationId": "0191eb5a-3c22-7901-8fb5-03716d654321",
      "code": "acme-industrial",
      "name": "ACME Industrial Corp",
      "createdAt": "2026-09-22T10:00:00.000Z",
      "updatedAt": "2026-09-22T10:00:00.000Z"
    }
  ],
  "pageInfo": {
    "nextCursor": "eyJ2ZXJzaW9uIjoxLCJvcmdhbml6YXRpb25JZCI6IjAxOTFlYjVhLTNjMjItNzkwMS04ZmI1LTAzNzE2ZDY1NDMyMSIsImNvZGUiOiJhY21lLWluZHVzdHJpYWwifQ"
  }
}
```

When no subsequent items remain, `pageInfo.nextCursor` is returned as `null`.

---

## Cursor Pagination Architecture

ProcureFlow implements keyset cursor pagination:
1. **Opaque Structure:** Cursors are Base64URL encoded representations of `{ version: 1, organizationId: string, code: string }`.
2. **Organization Binding:** Cursors are strictly bound to the requested `organizationId`. Submitting a cursor generated for Organization A to Organization B is rejected before database execution.
3. **No Offset Skips:** Pagination utilizes `WHERE code > :cursorCode ORDER BY code ASC LIMIT :limit + 1`, eliminating pagination drift under concurrent inserts.

---

## Error Responses

### 1. HTTP 400 Bad Request
Occurs when input validation fails, unknown properties are passed, route UUID is malformed, or an invalid cursor is supplied.

```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "message": "Invalid supplier cursor."
}
```

### 2. HTTP 401 Unauthorized
Occurs when the bearer token is missing, expired, signed by an untrusted issuer, or has mismatched audience.

```json
{
  "statusCode": 401,
  "message": "Unauthorized"
}
```

### 3. HTTP 404 Not Found (Anti-Enumeration Boundary)
Occurs when the organization does not exist OR when the organization exists but the caller is not an active member. Both cases return the identical response to prevent tenant enumeration:

```json
{
  "statusCode": 404,
  "error": "Not Found",
  "message": "Organization not found."
}
```

### 4. HTTP 409 Conflict
Occurs when attempting to create a supplier with a `code` that already exists within the target organization:

```json
{
  "statusCode": 409,
  "error": "Conflict",
  "message": "Supplier code already exists."
}
```

Note: The same `code` may exist in different organizations without conflict.

---

## Scope Limitations

The following capabilities are deliberately out of scope for PF-10:
* Supplier modification (`PUT`/`PATCH`) or deletion (`DELETE`).
* Full-text search or filtering beyond keyset code cursor pagination.
* Fine-grained RBAC permissions (both `OWNER` and `MEMBER` roles can create and list).
* Audit logging and outbox events.
