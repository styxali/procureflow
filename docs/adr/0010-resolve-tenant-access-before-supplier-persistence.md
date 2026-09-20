# ADR 0010: Resolve Tenant Access Before Supplier Persistence

**Status:** Accepted
**Date:** 2026-09-22
**Decision Owner:** Ali (@styxali)

---

## Context

ProcureFlow requires the implementation of its first tenant-owned business entity: Suppliers (`POST /v1/organizations/:organizationId/suppliers` and `GET /v1/organizations/:organizationId/suppliers`).

In a multi-tenant platform, tenant access authorization must prevent unauthorized cross-tenant data access, cross-tenant enumeration, and connection-pool leakage. A tenant selector passed in the URL (`:organizationId`) indicates the target organization the client requests to interact with, but it is **not** proof of authority.

Key architectural and security considerations:
1. **Route Selector vs. Authority:** The route parameter `:organizationId` is merely a requested tenant identifier. Proof of authority resides exclusively in the cryptographic signature of the OIDC bearer access token, which resolves to an authenticated principal mapped to an internal User and active OrganizationMembership.
2. **Timing of Context Setting:** Setting transaction-local PostgreSQL tenant context (`SET LOCAL app.current_organization_id = ...`) before verifying membership could inadvertently allow unprivileged callers to activate tenant context or exploit session leaks.
3. **Anti-Enumeration Security (404 Uniformity):** If a requested organization does not exist, or if an organization exists but the authenticated caller is not an active member, distinguishing between these two states (e.g. returning 404 for missing vs. 403 for forbidden) creates an existence oracle that allows callers to enumerate private tenant IDs across the platform.
4. **Defense in Depth:** Even with PostgreSQL Row-Level Security (RLS) actively enforced under `procureflow_app`, application query logic must still include explicit `where: { organizationId }` predicates to guard against regression if policies change or table structures evolve.
5. **Pagination Cursors:** Opaque pagination cursors must encode the pagination position (`code`) and be strictly bound to the target `organizationId`. Cursors are opaque identifiers, not authentication or authorization mechanisms, and cross-organization cursor injection must be rejected.
6. **Transaction Scope:** Transactions must remain strictly scoped to database operations (membership verification, context configuration, and supplier DDL/DML). Remote network calls, token validation, and cursor decoding must occur entirely outside database transactions.

---

## Decision

1. **Centralized Tenancy Gateway (`TenantAccessService`)**
   All Supplier database operations must execute through `TenantAccessService.run(principal, organizationId, operation)`.
   Inside an interactive database transaction:
   - Authenticated user identity is resolved and provisioned.
   - `OrganizationMembership` is checked for `(organizationId, user.id)` **before** any tenant context is configured.
   - If membership exists, `SET LOCAL app.current_organization_id = :organizationId` is executed.
   - The supplier query is executed within the verified tenant context.
   - If membership does not exist, `OrganizationMembershipRequiredError` is thrown and mapped to `OrganizationAccessDeniedError`.

2. **Anti-Enumeration Boundary (Consistent HTTP 404)**
   Both missing organizations and inaccessible organizations (where caller lacks membership) return an identical HTTP 404 response:
   ```json
   {
     "statusCode": 404,
     "error": "Not Found",
     "message": "Organization not found."
   }
   ```
   No database existence query is performed before membership resolution, eliminating existence oracles.

3. **Explicit Organization Predicates in Persistence Layer**
   In `PrismaSupplierRepository`, every query explicitly specifies `organizationId`:
   - `create`: `data: { organizationId, code, name }`
   - `list`: `where: { organizationId, ...(cursor ? { code: { gt: cursor.code } } : {}) }`
   This operates as deliberate defense-in-depth alongside PostgreSQL RLS.

4. **Coarse-Grained Initial Roles (OWNER and MEMBER)**
   For PF-10, both `OWNER` and `MEMBER` roles are authorized to create and list suppliers. Fine-grained RBAC is deferred to future milestones.

5. **Opaque Cursors with Strict Organization Binding**
   The cursor format is Base64URL JSON:
   ```json
   {
     "version": 1,
     "organizationId": "<route organization UUID>",
     "code": "<last returned supplier code>"
   }
   ```
   Decoding validates structure, version, and matches `cursor.organizationId === route.organizationId`. Any mismatch or malformation immediately returns HTTP 400 (`Invalid supplier cursor.`) before invoking repository logic.

---

## Consequences

- **Positive:** Cryptographically robust multi-tenant authorization. Cross-tenant leakage is prevented by both PostgreSQL RLS and explicit query predicates.
- **Positive:** Zero existence leakage; external observers cannot determine if an organization UUID exists without active membership.
- **Positive:** Cursors are securely isolated per organization and cannot be repurposed across tenants.
- **Trade-off:** Callers who belong to an organization but have an invalid token or missing membership receive 404 instead of 403, requiring clients to interpret 404 as "inaccessible or missing". This conforms to standard high-security enterprise SaaS API design.
