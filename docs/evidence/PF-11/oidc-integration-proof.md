# PF-11 OIDC Integration & Identity Decoupling Proof

## Core Architectural Principle

External OIDC authentication proves *identity* (issuer, subject, verified email). Internal PostgreSQL `OrganizationMembership` and `OrganizationInvitation` records authorize *business operations*.

Under no circumstances are Keycloak realm roles, resource access roles, OIDC groups, arbitrary JWT claims, or client request headers used for ProcureFlow business permissions.

## Implementation Details

1. **Identity Extraction in `JwtStrategy`:**
   - Evaluates incoming Bearer token against the OIDC JWKS endpoint.
   - Extracts:
     - `iss`: Issuer URI
     - `sub`: Subject identifier
     - `email`: Normalized lowercase email string (if present)
     - `email_verified`: Extracted as strict boolean (`payload.email_verified === true`). Missing, null, string, or false values evaluate to `false`.
   - Populates `AuthenticatedPrincipal`:
     ```typescript
     export interface AuthenticatedPrincipal {
       userId: string;
       issuer: string;
       subject: string;
       email?: string;
       emailVerified: boolean;
     }
     ```

2. **Session & Transaction Isolation:**
   - In `AuthenticatedTransactionHelper.runInAuthenticatedTransaction`:
     - Sets `app.current_user_id = principal.userId`.
     - When `principal.emailVerified === true` and `principal.email` is present, sets:
       ```sql
       SELECT set_config('app.current_verified_email', $1, true);
       ```
     - Otherwise, sets an empty string, ensuring missing or unverified emails fail closed under PostgreSQL RLS.

3. **Decoupling Verification:**
   - Unit tests in `apps/api/src/auth/presentation/strategies/jwt.strategy.spec.ts` prove:
     - Arbitrary roles/groups in JWT claims are discarded and have no effect.
     - `email_verified: true` correctly yields `emailVerified: true`.
     - `email_verified: false`, missing `email_verified`, or non-boolean values yield `emailVerified: false`.
   - Integration tests in `apps/api/test/organization-invitations.e2e-spec.ts` prove:
     - Acceptance succeeds when verified email matches the invitation email.
     - Acceptance fails (HTTP 404) when `email_verified: false` or when the verified email differs.
