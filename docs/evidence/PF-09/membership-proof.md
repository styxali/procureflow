# PF-09 Membership Authorization and Uniqueness Proof

## Invariants Verified

1. **Initial OWNER Assignment:**
   - When an organization is created by an authenticated user, an `OrganizationMembership` row is created linking `(organizationId, userId)` with `role = OWNER`.
   - Verified for Alice on Organization A and Bob on Organization B.

2. **Uniqueness Constraint Authority:**
   - PostgreSQL enforces `UNIQUE ("organization_id", "user_id")` on `organization_memberships`.
   - In `oidc-authentication.e2e-spec.ts`, attempting to insert a second membership for Alice on Organization A throws PostgreSQL unique constraint violation (Prisma error `P2002`).
   - Duplicate memberships cannot exist in the database.

3. **Restricted Membership Creation:**
   - The PostgreSQL security definer function `can_insert_membership` permits membership insertion only if:
     1. The target `userId` matches the current transaction's `app.current_user_id`.
     2. The role is `OWNER` and the organization has zero existing memberships (initial creation workflow).
     3. Or the current user is already an `OWNER` of that organization.
   - An arbitrary authenticated user cannot self-join existing third-party organizations.
