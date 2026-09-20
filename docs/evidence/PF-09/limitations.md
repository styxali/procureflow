# PF-09 Scope Boundaries and Limitations

1. **Supplier HTTP Endpoints Deferred (PF-10):**
   - PF-09 establishes OIDC authentication, internal User provisioning, OrganizationMembership verification, and the `TenantAccessService` boundary.
   - HTTP endpoints for Supplier creation, listing, or updating are deferred to PF-10.

2. **Bounded Role Model (OWNER and MEMBER Only):**
   - The initial membership model defines only `OWNER` and `MEMBER` roles.
   - Fine-grained procurement permissions (such as spend limits, requisition approver, buyer) and dynamic permission sets are intentionally out of scope.

3. **No Invitation State Machine:**
   - Invitation workflows, invitation tokens, email dispatch, and member invitation state machines are not implemented in PF-09.
   - Membership is established upon organization creation (for `OWNER`) or direct database management.

4. **Resource Server Scope Only:**
   - The API functions strictly as an OAuth2 / OIDC resource server validating Bearer access tokens.
   - Browser sessions, cookie-based sessions, CSRF mechanisms, and OAuth authorization code redirects are not handled by the API.

5. **Local Identity Provider Infrastructure:**
   - Keycloak 26.7.4 is provided via Docker Compose for local development convenience only.
   - The API is fully provider-neutral and standard-compliant, designed to interface with any OIDC-compliant identity provider in production environments.

6. **Hosted CI:**
   - Hosted CI workflows remain undeclared; local repository verification via `pnpm check` constitutes the authoritative gate.
