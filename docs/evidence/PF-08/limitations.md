# PF-08 Limitations & Known Boundaries

The following intentional boundaries and limitations are documented for PF-08:

1. **No User Authentication or OIDC Integration:**
   - PF-08 proves database-level tenant isolation using `app.current_organization_id`.
   - It does not authenticate human users, issue JWTs, or validate identity provider claims.

2. **No Organization Membership Enforcement:**
   - RLS verifies *which tenant's data may be accessed*.
   - RLS does not verify *whether the calling user is a legitimate member of that organization*.
   - Membership validation belongs to the application authorization layer (PF-09+).

3. **No Supplier HTTP Endpoints:**
   - The `Supplier` entity is modeled and enforced exclusively at the database layer.
   - Exposing `POST /v1/suppliers` or `GET /v1/suppliers` without prior authentication would create an insecure, unauthenticated endpoint. HTTP routes will be introduced once authentication and membership are established.

4. **No RLS on Organizations Root Table:**
   - `Organization` remains un-scoped by RLS because resolving an organization by slug or ID is the prerequisite bootstrap step before tenant context can be initialized.

5. **Prisma Driver Adapter Interactive Transaction Dependency:**
   - Every tenant query must execute within `runInTenantTransaction` using the provided `tx` client.
   - Directly querying `this.prisma.supplier` outside of the transaction callback will hit missing-context RLS rejection.
