# PF-09 Implementation Notes

## Architecture Overview

1. **Authentication Architecture:**
   - Standard Passport-JWT strategy utilizing `jwks-rsa` pinned to `3.1.0` (providing universal `jose@4` compatibility for CommonJS Jest test runs).
   - Only RS256 algorithm accepted.
   - Required claims: `iss`, `sub`, `aud`, `exp`.
   - Normalizes valid tokens into immutable `AuthenticatedPrincipal` objects.
   - `JwtAuthGuard` guards controllers and endpoints, returning clean HTTP 401 without leaking JWKS or stack trace details.

2. **Database Schema Additions:**
   - Table `users`:
     - Primary key: `id UUID DEFAULT uuidv7()`.
     - Unique authority: `UNIQUE ("auth_issuer", "auth_subject")`.
     - Mutable profile fields: `email`, `display_name`.
     - Database trigger: `set_users_updated_at`.
     - RLS enforced to allow `procureflow_app` access only to matching session variables or `app.current_user_id`.
   - Enum `OrganizationRole`: `OWNER`, `MEMBER`.
   - Table `organization_memberships`:
     - Primary key: `id UUID DEFAULT uuidv7()`.
     - Unique authority: `UNIQUE ("organization_id", "user_id")`.
     - Foreign keys to `organizations` and `users` with `ON DELETE RESTRICT ON UPDATE CASCADE`.
     - Database trigger: `set_organization_memberships_updated_at`.
     - RLS enforced with security definer `can_insert_membership` allowing initial `OWNER` creation during organization bootstrap or delegation by existing `OWNER`.

3. **Transaction Helpers:**
   - `runInAuthenticatedTransaction`:
     - Sets `app.current_auth_issuer` and `app.current_auth_subject` with `is_local = true`.
     - Upserts `User` by `(authIssuer, authSubject)` and updates mutable profile fields.
     - Sets `app.current_user_id` with `is_local = true`.
     - Executes callback within the interactive transaction.
   - `runInAuthorizedTenantTransaction`:
     - Executes authenticated transaction setup.
     - Queries `organizationMembership` for `(organizationId, user.id)`.
     - Throws `OrganizationMembershipRequiredError` if membership is missing, BEFORE setting tenant context.
     - If verified, sets `app.current_organization_id` with `is_local = true` and invokes callback.

4. **Tenancy Gateway Service:**
   - `TenantAccessService.run(principal, organizationId, operation)` encapsulates verified tenant execution, ensuring future PF-10 Supplier APIs do not independently parse headers or bypass membership checks.

5. **Atomic Organization Creation:**
   - `POST /v1/organizations` is protected by `JwtAuthGuard`.
   - Injects `CurrentPrincipal`.
   - Executes inside `runInAuthenticatedTransaction` creating both the `Organization` and the initial `OWNER` `OrganizationMembership` atomically.
