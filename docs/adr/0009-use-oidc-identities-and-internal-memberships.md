# ADR-0009: Use OIDC Identities and Internal Organization Memberships

* **Status:** Accepted
* **Date:** 2026-09-21
* **Decision owner:** Ali (@styxali)

---

## 1. Context and Problem Statement

ProcureFlow is a multi-tenant enterprise procurement platform where access to organizational resources (such as suppliers, requisitions, and purchase orders) requires unambiguous identity verification and strict tenant-boundary authorization.

In PF-08, we introduced PostgreSQL Row-Level Security (RLS) to enforce tenant data isolation at the database layer using transaction-local settings (`app.current_organization_id`). However, RLS intentionally does not answer the preceding security questions:
1. *Who is presenting this API request?* (Authentication)
2. *Which internal ProcureFlow identity corresponds to this caller?* (Internal User Identity)
3. *Does this caller hold verified authority to access the requested Organization?* (Membership Authorization)

A vulnerable multi-tenant architecture might attempt to solve these by trusting incoming HTTP headers (e.g. `X-Organization-Id` or `X-User-Id`), relying on mutable profile identifiers (e.g. email addresses), or embedding tenant authorization claims directly into identity tokens. Such designs introduce critical security flaws:
* **Header Spoofing:** Any client can forge an arbitrary organization ID header, leading to cross-tenant compromise if authorization checks are absent.
* **Identity Collision:** Emails are mutable profile data across OIDC identity providers and enterprise identity lifecycle systems (e.g. name changes, domain migrations). Using email as a primary key or unique identity anchor risks account hijacking or stale data linkage.
* **Token Claim Staleness:** Embedding organization membership in token claims (e.g., in a JWT) means membership revocation, role demotions, or organization offboarding cannot take effect until token expiration.
* **Layer Collapsing:** Conflating authentication, authorization, and database row-level security creates single points of failure where a bug in one layer exposes all tenant data.

---

## 2. Decision Drivers

1. **Clear Separation of Security Layers:**
   * **Authentication:** Validates the cryptographic signature, issuer, audience, and expiration of standard OpenID Connect (OIDC) access tokens.
   * **Internal Identity:** Resolves the external cryptographic identity `(iss, sub)` to an internal ProcureFlow `User` record.
   * **Membership Authorization:** Verifies in PostgreSQL that the internal `User` holds an active `OrganizationMembership` (`OWNER` or `MEMBER`) for the target organization.
   * **Row-Level Security (RLS):** Constrains database queries via transaction-local context (`set_config(..., true)`) so the restricted database runtime role can only access rows belonging to that verified organization.
   None of these layers replaces another. Each layer acts as an independent defense boundary.

2. **Immutable Identity Anchors (`authIssuer`, `authSubject`):**
   * The composite key `(authIssuer, authSubject)` is the sole immutable authority identifying an external caller.
   * Email and display names are mutable profile attributes that may update over time without altering the internal user's primary key (`id`) or their organization memberships.

3. **Untrusted Tenant Headers:**
   * Incoming client requests must never be allowed to declare or select tenant authority via arbitrary HTTP headers (`X-Organization-Id`, `X-Tenant-Id`, or request body properties).
   * Organization context must only be established after database-verified membership resolution.

4. **Membership Verification Before Tenant Context:**
   * Setting the transaction-local PostgreSQL tenant context (`app.current_organization_id`) must occur **strictly after** the database verifies an active membership for the authenticated user.
   * If membership verification fails, tenant context is never set, and the transaction aborts with an application-safe `OrganizationMembershipRequiredError`.

5. **Atomic Organization and Ownership Provisioning:**
   * Organization creation requires: (a) authenticated principal, (b) internal user provisioning/profile update, (c) organization record insertion, and (d) initial `OWNER` membership insertion.
   * All steps must execute within a single atomic database transaction. If membership insertion fails, the organization creation rolls back completely.

6. **Provider Neutrality and Local Development Infrastructure:**
   * The business API speaks standard OIDC, JWT (RS256), and JWKS protocols without Keycloak-specific SDKs or vendor coupling.
   * Keycloak is utilized strictly as local development infrastructure (running via Docker Compose with deterministic realm import).

7. **Strict Boundary Adherence (No Supplier APIs Yet):**
   * PF-09 establishes OIDC authentication, internal users, memberships, and the `TenantAccessService` gateway.
   * Supplier HTTP endpoints remain deferred to PF-10.

---

## 3. Decision

We implement an end-to-end, defense-in-depth authentication and tenant resolution architecture:

```
Incoming Request
  │
  ├─► Authorization: Bearer <RS256 JWT>
  │
  ▼
[JwtAuthGuard / Passport OIDC Strategy]
  │  1. Validates signature against OIDC JWKS (RS256 only)
  │  2. Validates claims: iss, aud, exp, sub
  │  3. Normalizes into AuthenticatedPrincipal (iss, sub, email, displayName)
  │
  ▼
[OrganizationsController / TenantAccessService]
  │
  ▼
[Database Transaction Boundary]
  │
  ├─► runInAuthenticatedTransaction:
  │     1. Begins Prisma interactive transaction
  │     2. SELECT set_config('app.current_auth_issuer', iss, true),
  │               set_config('app.current_auth_subject', sub, true)
  │     3. Upserts User by (authIssuer, authSubject), updates profile fields
  │     4. SELECT set_config('app.current_user_id', user.id, true)
  │     5. Invokes operation
  │
  └─► runInAuthorizedTenantTransaction (for tenant-scoped operations):
        1. Executes authenticated transaction steps (1-4 above)
        2. Queries OrganizationMembership for (organizationId, user.id)
        3. IF NOT FOUND -> aborts immediately with OrganizationMembershipRequiredError
        4. IF FOUND -> SELECT set_config('app.current_organization_id', organizationId, true)
        5. Invokes tenant-scoped operation with verified RLS context
```

### Detailed Invariants

1. **Token Validation Contract:**
   * Required claims: `iss`, `sub`, `aud`, `exp`.
   * Permitted algorithm: `RS256` exclusively. Symmetric algorithms (HS256) or unverified tokens are rejected with HTTP 401.
   * Public errors: Authentication failures return sanitized HTTP 401 responses without leaking internal stack traces, JWKS URLs, or cryptographic key details.

2. **User Identity & Persistence:**
   * Table `users`:
     * `id`: UUIDv7 primary key (`@default(dbgenerated("uuidv7()"))`).
     * `auth_issuer`: VARCHAR(500) NOT NULL.
     * `auth_subject`: VARCHAR(255) NOT NULL.
     * `email`: VARCHAR(255) NULL.
     * `display_name`: VARCHAR(255) NULL.
     * `created_at`: TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp().
     * `updated_at`: TIMESTAMPTZ NOT NULL via database trigger `set_users_updated_at`.
     * `UNIQUE ("auth_issuer", "auth_subject")`.

3. **Organization Memberships:**
   * Table `organization_memberships`:
     * `id`: UUIDv7 primary key (`@default(dbgenerated("uuidv7()"))`).
     * `organization_id`: UUID NOT NULL, FK to `organizations(id)` ON DELETE RESTRICT ON UPDATE CASCADE.
     * `user_id`: UUID NOT NULL, FK to `users(id)` ON DELETE RESTRICT ON UPDATE CASCADE.
     * `role`: `OrganizationRole` enum (`OWNER`, `MEMBER`).
     * `created_at`: TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp().
     * `updated_at`: TIMESTAMPTZ NOT NULL via database trigger `set_organization_memberships_updated_at`.
     * `UNIQUE ("organization_id", "user_id")`.

4. **PostgreSQL RLS on Identity Tables:**
   * `users` has RLS enabled and forced:
     * `procureflow_app` can only read/upsert the row matching `app.current_auth_issuer` + `app.current_auth_subject` or `app.current_user_id`.
   * `organization_memberships` has RLS enabled and forced:
     * `procureflow_app` can only query memberships for `app.current_user_id`.
     * Membership insertion is governed by a secure `can_insert_membership` function permitting the initial `OWNER` during organization creation or an existing `OWNER`.

5. **Tenant Access Gateway (`TenantAccessService`):**
   * Encapsulates tenant authorization in the application layer.
   * Consumes `AuthenticatedPrincipal` and `organizationId`, delegating directly to `runInAuthorizedTenantTransaction`.
   * Future PF-10 Supplier API modules will inject `TenantAccessService` to execute isolated operations without manually querying memberships or manipulating database context.

---

## 4. Consequences

### Positive
* **Cryptographic Rigor:** API access is bound to verified, signed OIDC tokens issued by an authorized identity provider.
* **Identity Stability:** User accounts are anchored to immutable `(issuer, subject)` tuples, completely immune to email address modifications or reassignments.
* **Defense-in-Depth:** A bug in application code cannot bypass tenant isolation: membership is strictly required before tenant context is set, and PostgreSQL RLS isolates database queries even if an application filter is omitted.
* **Zero Connection Pool Leakage:** All context variables (`app.current_auth_issuer`, `app.current_auth_subject`, `app.current_user_id`, `app.current_organization_id`) use `set_config(..., ..., true)`, guaranteeing automatic rollback upon transaction conclusion.
* **Atomicity:** Organizations cannot exist in an unowned or orphaned state; the creator is atomically assigned the `OWNER` role.

### Negative / Trade-offs
* Every tenant transaction requires an interactive Prisma transaction with lightweight PostgreSQL context setting queries.
* Integration tests require ephemeral RSA keys and JWKS servers (or a running Keycloak instance) to mint valid access tokens.
