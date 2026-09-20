# PF-11 Verified Email Identity Proof

## Verified Email Authentication & Context Enforcement

1. **OIDC Claims Validation:**
   - In `apps/api/src/auth/jwt.strategy.ts`:
     ```typescript
     const emailVerified = raw.email_verified === true;
     ```
   - Missing, non-boolean, or falsy `email_verified` values evaluate to `false`.
   - Populated into `AuthenticatedPrincipal.emailVerified`.

2. **Transaction-Local Setting (`app.current_verified_email`):**
   - In `packages/database/src/auth-transaction.ts`:
     ```typescript
     const isVerified = identity.emailVerified === true;
     const verifiedEmail =
       isVerified && typeof identity.email === "string" && identity.email.trim().length > 0
         ? identity.email.trim().toLowerCase()
         : "";

     await tx.$queryRaw(
       Prisma.sql`SELECT set_config('app.current_verified_email', ${verifiedEmail}, true)`,
     );
     ```
   - If unverified or missing, `app.current_verified_email` is set to empty string `""` (failing closed).

3. **Pre-Database Fast Rejection:**
   - In `AcceptInvitationService.execute`:
     ```typescript
     if (!principal.email || principal.emailVerified !== true) {
       throw new InvitationNotFoundError();
     }
     ```
   - Fails closed with uniform HTTP 404 before querying the database, preventing token existence probing.

4. **Integration Verification:**
   - `apps/api/test/organization-invitations.e2e-spec.ts` (test 6): Bob with `email_verified: false` returns HTTP 404 "Organization invitation not found."
   - `apps/api/test/organization-invitations.e2e-spec.ts` (test 5): Charlie with a different verified email returns HTTP 404 "Organization invitation not found."
