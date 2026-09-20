# PF-11 Migration Review

## Migration: `20260923000000_add_organization_invitations`

### 1. Schema Invariants & Conventions
- **Table:** `organization_invitations`
- **Primary Key:** `id UUID NOT NULL DEFAULT uuidv7()` (native PostgreSQL 18 UUIDv7).
- **Token Hash:** `token_hash CHAR(64) NOT NULL UNIQUE` (stores lowercase hex SHA-256 digest; NO plaintext token column).
- **Invited Email:** `invited_email VARCHAR(320) NOT NULL`.
- **Role:** `role "OrganizationRole" NOT NULL DEFAULT 'MEMBER'`.
- **Foreign Keys:**
  - `organization_id REFERENCES organizations(id) ON DELETE RESTRICT ON UPDATE CASCADE`
  - `created_by_user_id REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE`
  - `accepted_by_user_id REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE`
- **Trigger:** Database-owned `set_organization_invitations_updated_at` before update trigger (NO Prisma `@updatedAt`).

### 2. Indexes
- Lookup indexes: `organization_id`, `invited_email`, `expires_at`.
- Unique token hash index: `organization_invitations_token_hash_key`.
- Partial unique active index:
  ```sql
  CREATE UNIQUE INDEX "organization_invitations_active_email_key"
      ON "organization_invitations"("organization_id", lower("invited_email"))
      WHERE "accepted_at" IS NULL AND "revoked_at" IS NULL;
  ```

### 3. Permissions & Row-Level Security
- Role privileges: `GRANT SELECT, INSERT, UPDATE ON TABLE "organization_invitations" TO procureflow_app;` (strictly `NO DELETE`).
- `ALTER TABLE "organization_invitations" ENABLE ROW LEVEL SECURITY;`
- `ALTER TABLE "organization_invitations" FORCE ROW LEVEL SECURITY;`
- Policies:
  - `owner_invitation_select_policy`
  - `invitee_invitation_select_policy`
  - `owner_invitation_insert_policy`
  - `owner_invitation_update_policy`
  - `invitee_invitation_update_policy`
- Updated `can_insert_membership(p_org_id, p_user_id, p_role)` security definer function allowing `MEMBER` insertion when authorized by valid `app.current_invitation_id`.
