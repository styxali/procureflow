# PF-10 OIDC Integration Proof

## Test Environment
- Executed via `apps/api/test/suppliers.e2e-spec.ts`.
- Uses ephemeral RSA key pair and local JWKS HTTP mock server.
- Verifies real NestJS `PassportStrategy(Strategy, "jwt")` and `passport-jwt` with `jwks-rsa`.
- Tests against real PostgreSQL 18 container running restricted `procureflow_app` user.

## Verified Authentication Invariants
1. **Missing Bearer Token**:
   - `POST /v1/organizations/:id/suppliers` without `Authorization` header -> HTTP 401 Unauthorized.
   - `GET /v1/organizations/:id/suppliers` without `Authorization` header -> HTTP 401 Unauthorized.
2. **Invalid / Expired Token**:
   - Token with wrong issuer -> HTTP 401.
   - Token with wrong audience -> HTTP 401.
   - Token past expiration timestamp -> HTTP 401.
3. **Valid Token Principal Extraction**:
   - Valid signed token produces `AuthenticatedPrincipal` (`authIssuer`, `authSubject`).
   - `TenantAccessService` uses principal identity to resolve the internal `User` and `OrganizationMembership`.
   - The membership's `organizationId` is matched against the requested route `:organizationId`.
