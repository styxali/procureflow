# PF-11 Invitation Row-Level Security Proof

## Row-Level Security Policies on `organization_invitations`

1. **Table Configuration:**
   - Both `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY` are enforced on `organization_invitations` and `organization_memberships`.
   - Verified via direct PostgreSQL catalog query in `test/organization-invitations.e2e-spec.ts`:
     ```sql
     SELECT relname, relrowsecurity, relforcerowsecurity
     FROM pg_class
     WHERE relname IN ('organization_invitations', 'organization_memberships', 'suppliers');
     ```
     Result: All three tables have `relrowsecurity = true` and `relforcerowsecurity = true`.

2. **Role Restrictions:**
   - Application connects using `procureflow_app` (`NOSUPERUSER`, `NOBYPASSRLS`).
   - Granted privileges: `SELECT, INSERT, UPDATE` on `organization_invitations` (strictly `NO DELETE`).

3. **Owner Management Policies:**
   - `owner_invitation_select_policy`: Row visible only if caller is `OWNER` of the organization.
   - `owner_invitation_insert_policy`: Enforces `created_by_user_id == current_user_id`, `role == 'MEMBER'`, and caller has `OWNER` membership.
   - `owner_invitation_update_policy`: Permits revocation (`revoked_at = NOW()`) by existing `OWNER`.

4. **Invitee Claim & Acceptance Policies:**
   - `invitee_invitation_select_policy`: Invitee can only query rows where `lower(invited_email) == lower(current_setting('app.current_verified_email', true))`.
   - `invitee_invitation_update_policy`: Permits updating `accepted_at` and `accepted_by_user_id` when verified email matches and role remains `MEMBER`.
