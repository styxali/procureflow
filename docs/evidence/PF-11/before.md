# PF-11 Baseline Architecture (Before)

## Prior State (PF-10)
Prior to PF-11:
1. **Unconstrained Member Capabilities:** All authenticated members of an organization held identical privileges. Both `OWNER` and `MEMBER` roles could execute `create` and `list` operations on suppliers (`POST /v1/organizations/:id/suppliers` and `GET /v1/organizations/:id/suppliers`).
2. **Direct Tenant Gateway Persistence:** `PrismaSupplierRepository` delegated directly to `TenantAccessService.run()`. It checked membership existence for `(organizationId, user.id)` but had no concept of organization-level permissions or role distinction.
3. **No Invitation Lifecycle:** Adding a new member to an organization required manual database insertion or test fixture manipulation. No public API existed to invite users or claim memberships.
4. **OIDC Identity Claims:** While `JwtStrategy` extracted `email`, it did not validate or expose `email_verified`, nor did database transactions track verified email context.
5. **Database Schema:** The database lacked an `organization_invitations` table, corresponding RLS policies, and partial indexes for active invitation management.
