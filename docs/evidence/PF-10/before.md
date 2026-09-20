# PF-10 Starting State

- Captured: 2026-09-20T20:00:00Z
- Node: v24.18.0
- pnpm: 11.15.1
- PostgreSQL: 18.6-bookworm
- Prisma: 7.10.0
- Keycloak: 26.7.4 (quay.io/keycloak/keycloak:26.7.4)

## Baseline State
- PF-08 enforced PostgreSQL Row Level Security on the `suppliers` table (`ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY`).
- PF-09 established OIDC/JWKS authentication, internal `User` and `OrganizationMembership` provisioning, and the `TenantAccessService` gateway.
- Prior to PF-10:
  - No public Supplier HTTP API endpoints existed (`POST /v1/organizations/:organizationId/suppliers` or `GET /v1/organizations/:organizationId/suppliers`).
  - No domain entity, repository port, application services, cursor codec, or presentation DTOs existed for Suppliers.
  - The Supplier unique index was named `suppliers_organization_id_code_key` rather than the canonical index name `suppliers_organization_code_key`.
  - The API lacked keyset-based cursor pagination and cross-tenant anti-enumeration boundaries for tenant-scoped resource queries.
