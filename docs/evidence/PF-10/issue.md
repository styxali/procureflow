# PF-10 Problem Statement and Architectural Requirements

## Business Context
Tenants need the ability to record and list external commercial suppliers within their organizational boundary. This represents the first public tenant-owned operational domain capability in ProcureFlow.

## Requirements
1. **Authenticated Access**: Endpoints `POST /v1/organizations/:organizationId/suppliers` and `GET /v1/organizations/:organizationId/suppliers` must require a valid signed OIDC Bearer token verified against JWKS.
2. **Tenant Membership Resolution**: The route `:organizationId` is a requested selector, not proof of authorization. The system must verify that the authenticated principal has an active membership in the organization before establishing transaction-local tenant context.
3. **Anti-Enumeration Boundary**: If the organization does not exist, or exists but the caller is not a member, the system must return an identical HTTP 404 response (`{"statusCode":404,"error":"Not Found","message":"Organization not found."}`) without leaking existence or identity.
4. **Defense-in-Depth Persistence**: In addition to PostgreSQL RLS evaluating `app.current_organization_id`, repository queries must explicitly bind `data.organizationId` and `where.organizationId`.
5. **Deterministic Keyset Pagination**: Listing suppliers must sort by `code ASC`, accept `limit` between 1 and 100 (default 20), fetch `limit + 1` internally, and encode an opaque Base64URL cursor bound strictly to the organization.
6. **Precise Conflict Translation**: Only a unique violation on `suppliers_organization_code_key` translates to HTTP 409 (`Supplier code already exists.`). All other errors must be rethrown.
7. **Canonical Schema Alignment**: Forward migration to rename `suppliers_organization_id_code_key` to `suppliers_organization_code_key` without dropping or rebuilding tables/indexes.
