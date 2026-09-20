# PF-09 — OIDC Authentication, Users, Memberships, and Verified Tenant Resolution

## Outcome
OIDC access token -> validated principal -> internal user -> verified organization membership -> transaction-local tenant context -> RLS-protected operation.

## Security boundaries
- Authentication proves cryptographic external identity.
- Internal provisioning maps issuer + subject to one ProcureFlow user.
- Membership proves organization access.
- RLS limits database rows inside the verified tenant transaction.
- None of these layers replaces another.

## Trusted claims
- iss
- sub
- aud
- exp
- optional profile: email, name, preferred_username

## Explicitly untrusted
- X-User-Id
- X-Organization-Id
- request-body userId
- request-body membership role
- unsigned JWT payloads
- ID tokens used as API access tokens

## Organization creation
POST /v1/organizations becomes authenticated and atomically creates the organization plus an OWNER membership.

## Tenant resolution
Membership must be verified before app.current_organization_id is set. Context remains transaction-local and pool-safe.

## Local IdP
Keycloak is local development/test infrastructure only. API contracts remain standard OIDC/JWT/JWKS and provider-neutral.

## Verification policy
Focused tests may run during implementation. Final local gate runs pnpm check exactly once. act is not a routine PF-09 gate unless CI workflow files themselves change.

## Excluded
- supplier HTTP API
- fine-grained RBAC/ABAC
- invitations / membership admin
- browser login/session implementation
- refresh-token storage
- service accounts / M2M
- broker/cache/event/telemetry/deployment work
