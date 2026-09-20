# PF-10 — Authenticated Tenant Supplier APIs

## Outcome
Signed OIDC access token -> principal -> internal user -> membership -> tenant transaction -> PostgreSQL RLS -> Supplier persistence -> HTTP response.

## Endpoints
- POST /v1/organizations/:organizationId/suppliers
- GET /v1/organizations/:organizationId/suppliers

## Security boundary
- organizationId is a requested tenant selector, never proof of access
- no tenant header exists
- TenantAccessService verifies membership before tenant context
- missing and inaccessible organizations share the same 404 response
- RLS remains database defense in depth
- explicit organization predicates remain in Supplier queries

## Supplier contract
- code: 2-63, lowercase alphanumeric segments separated by single hyphens
- name: trim then 2-200
- unique code per organization
- explicit response mapping

## Listing contract
- code ASC
- default 20
- maximum 100
- Base64URL versioned cursor bound to organizationId + code
- cursor is opaque but not secret and never authorizes access

## Error contract
- 401 missing/invalid bearer
- 400 invalid organization UUID/body/query/cursor
- 404 missing or inaccessible organization
- 409 matching Supplier-code uniqueness conflict

## Verification policy
Focused tests while implementing. One final pnpm check. No routine act unless CI workflow files themselves change.

## Excluded
- update/delete/search/contacts
- fine-grained RBAC
- invitations
- audit/idempotency/outbox/events
- OpenAPI/UI
