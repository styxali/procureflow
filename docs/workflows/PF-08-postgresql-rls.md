# PF-08 — PostgreSQL Row-Level Security

## Outcome
Enforce tenant isolation inside PostgreSQL for the first tenant-owned entity: Supplier.

## Database authority
Migration authority owns schema/policies. A restricted runtime identity executes application queries and cannot bypass RLS.

## Tenant query path
verified organization identity -> runInTenantTransaction(organizationId) -> Prisma interactive transaction -> transaction-local PostgreSQL tenant context -> supplier query -> RLS policy

## Security invariants
- Missing tenant context: no supplier rows visible and no supplier writes allowed.
- Tenant A: Tenant A supplier rows only.
- Tenant B: Tenant B supplier rows only.
- Runtime identity: NOSUPERUSER, NOBYPASSRLS, not table owner.
- Tenant context is transaction-local and must not survive pool reuse.
- Concurrent tenants remain isolated.

## Supplier contract
- organization-owned
- organization-local supplier code
- code unique inside one organization, reusable across organizations
- no supplier HTTP endpoint in PF-08

## PostgreSQL policy contract
- ENABLE ROW LEVEL SECURITY
- FORCE ROW LEVEL SECURITY
- policy targets restricted runtime privilege role
- USING protects visibility/update/delete eligibility
- WITH CHECK protects insert/update destination tenant
- tenant ID comes from transaction-local app.current_organization_id

## Compatibility
- preserve the current PostgreSQL/Prisma/Node/pnpm pins
- preserve current PF-05/PF-06/PF-07 behavior
- adapt the historical Step 8 intent to the current repository layout and existing role model; do not reintroduce stale versions or duplicate infrastructure

## Proof
- role metadata
- table owner metadata
- installed policy metadata
- missing-context denial
- cross-tenant SELECT isolation
- cross-tenant INSERT/UPDATE/DELETE denial
- organization-scoped uniqueness
- pool reuse leakage test
- concurrent tenant transaction test
- API runs with restricted runtime database identity
- migrations remain under migration authority
- existing organization endpoint remains green

## Excluded
- authentication / OIDC
- users / memberships / invitations
- supplier HTTP API
- authorization roles / RBAC
- audit / idempotency / outbox / RabbitMQ / Redis
