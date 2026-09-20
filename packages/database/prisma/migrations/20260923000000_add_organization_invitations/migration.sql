-- ==============================================================================
-- ProcureFlow Migration 20260923000000_add_organization_invitations
-- Adds organization_invitations table, indexes, trigger, and Row-Level Security.
-- Updates can_insert_membership function to support secure invitation acceptance.
-- Preserves native uuidv7() defaults and restricted procureflow_app execution.
-- Owner role: procureflow_owner (NOLOGIN schema/object owner).
-- Executed by: procureflow_migrator (LOGIN with SET ROLE procureflow_owner).
-- ==============================================================================

SET ROLE procureflow_owner;

-- 1. Create organization_invitations table
CREATE TABLE "organization_invitations" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "invited_email" VARCHAR(320) NOT NULL,
    "role" "OrganizationRole" NOT NULL DEFAULT 'MEMBER',
    "token_hash" CHAR(64) NOT NULL,
    "created_by_user_id" UUID NOT NULL,
    "accepted_by_user_id" UUID,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "accepted_at" TIMESTAMPTZ(6),
    "revoked_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organization_invitations_pkey" PRIMARY KEY ("id")
);

-- 2. Unique token hash index
CREATE UNIQUE INDEX "organization_invitations_token_hash_key"
    ON "organization_invitations"("token_hash");

-- 3. Standard lookup indexes
CREATE INDEX "organization_invitations_organization_id_idx"
    ON "organization_invitations"("organization_id");

CREATE INDEX "organization_invitations_invited_email_idx"
    ON "organization_invitations"("invited_email");

CREATE INDEX "organization_invitations_expires_at_idx"
    ON "organization_invitations"("expires_at");

-- 4. Partial unique index for active invitations per org + lower(email)
CREATE UNIQUE INDEX "organization_invitations_active_email_key"
    ON "organization_invitations"("organization_id", lower("invited_email"))
    WHERE "accepted_at" IS NULL AND "revoked_at" IS NULL;

-- 5. Foreign keys
ALTER TABLE "organization_invitations"
    ADD CONSTRAINT "organization_invitations_organization_id_fkey"
    FOREIGN KEY ("organization_id")
    REFERENCES "organizations"("id")
    ON DELETE RESTRICT
    ON UPDATE CASCADE;

ALTER TABLE "organization_invitations"
    ADD CONSTRAINT "organization_invitations_created_by_user_id_fkey"
    FOREIGN KEY ("created_by_user_id")
    REFERENCES "users"("id")
    ON DELETE RESTRICT
    ON UPDATE CASCADE;

ALTER TABLE "organization_invitations"
    ADD CONSTRAINT "organization_invitations_accepted_by_user_id_fkey"
    FOREIGN KEY ("accepted_by_user_id")
    REFERENCES "users"("id")
    ON DELETE RESTRICT
    ON UPDATE CASCADE;

-- 6. Trigger for updated_at
CREATE OR REPLACE FUNCTION update_organization_invitations_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER set_organization_invitations_updated_at
BEFORE UPDATE ON "organization_invitations"
FOR EACH ROW
EXECUTE FUNCTION update_organization_invitations_updated_at();

-- 7. Grant DML privileges to restricted app role (NO DELETE)
GRANT SELECT, INSERT, UPDATE ON TABLE "organization_invitations" TO procureflow_app;

-- 8. Enable and force Row Level Security
ALTER TABLE "organization_invitations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "organization_invitations" FORCE ROW LEVEL SECURITY;

-- 9. Row Level Security policies on organization_invitations
CREATE POLICY "owner_invitation_select_policy" ON "organization_invitations"
    FOR SELECT
    TO procureflow_app, procureflow_owner
    USING (
        "organization_id" = NULLIF(current_setting('app.current_organization_id', true), '')::UUID
        AND EXISTS (
            SELECT 1 FROM "organization_memberships"
            WHERE "organization_id" = "organization_invitations"."organization_id"
              AND "user_id" = NULLIF(current_setting('app.current_user_id', true), '')::UUID
              AND "role" = 'OWNER'
        )
    );

CREATE POLICY "invitee_invitation_select_policy" ON "organization_invitations"
    FOR SELECT
    TO procureflow_app, procureflow_owner
    USING (
        lower("invited_email") = lower(NULLIF(current_setting('app.current_verified_email', true), ''))
    );

CREATE POLICY "owner_invitation_insert_policy" ON "organization_invitations"
    FOR INSERT
    TO procureflow_app, procureflow_owner
    WITH CHECK (
        "organization_id" = NULLIF(current_setting('app.current_organization_id', true), '')::UUID
        AND "created_by_user_id" = NULLIF(current_setting('app.current_user_id', true), '')::UUID
        AND "role" = 'MEMBER'
        AND EXISTS (
            SELECT 1 FROM "organization_memberships"
            WHERE "organization_id" = "organization_invitations"."organization_id"
              AND "user_id" = NULLIF(current_setting('app.current_user_id', true), '')::UUID
              AND "role" = 'OWNER'
        )
    );

CREATE POLICY "owner_invitation_update_policy" ON "organization_invitations"
    FOR UPDATE
    TO procureflow_app, procureflow_owner
    USING (
        "organization_id" = NULLIF(current_setting('app.current_organization_id', true), '')::UUID
        AND EXISTS (
            SELECT 1 FROM "organization_memberships"
            WHERE "organization_id" = "organization_invitations"."organization_id"
              AND "user_id" = NULLIF(current_setting('app.current_user_id', true), '')::UUID
              AND "role" = 'OWNER'
        )
    )
    WITH CHECK (
        "organization_id" = NULLIF(current_setting('app.current_organization_id', true), '')::UUID
        AND "role" = 'MEMBER'
        AND EXISTS (
            SELECT 1 FROM "organization_memberships"
            WHERE "organization_id" = "organization_invitations"."organization_id"
              AND "user_id" = NULLIF(current_setting('app.current_user_id', true), '')::UUID
              AND "role" = 'OWNER'
        )
    );

CREATE POLICY "invitee_invitation_update_policy" ON "organization_invitations"
    FOR UPDATE
    TO procureflow_app, procureflow_owner
    USING (
        lower("invited_email") = lower(NULLIF(current_setting('app.current_verified_email', true), ''))
    )
    WITH CHECK (
        lower("invited_email") = lower(NULLIF(current_setting('app.current_verified_email', true), ''))
        AND "accepted_by_user_id" = NULLIF(current_setting('app.current_user_id', true), '')::UUID
        AND "role" = 'MEMBER'
    );

-- 10. Update can_insert_membership function to support MEMBER insertion via verified invitation
CREATE OR REPLACE FUNCTION can_insert_membership(p_org_id UUID, p_user_id UUID, p_role "OrganizationRole")
RETURNS BOOLEAN AS $$
DECLARE
    v_invitation_id UUID;
BEGIN
    -- Only the current authenticated user can have a membership inserted for them
    IF p_user_id IS DISTINCT FROM NULLIF(current_setting('app.current_user_id', true), '')::UUID THEN
        RETURN FALSE;
    END IF;

    -- 1. Initial OWNER creation in the same workflow: organization currently has no memberships
    IF p_role = 'OWNER' AND NOT EXISTS (
        SELECT 1 FROM "organization_memberships" WHERE "organization_id" = p_org_id
    ) THEN
        RETURN TRUE;
    END IF;

    -- 2. Management by existing OWNER of the organization
    IF EXISTS (
        SELECT 1 FROM "organization_memberships"
        WHERE "organization_id" = p_org_id
          AND "user_id" = p_user_id
          AND "role" = 'OWNER'
    ) THEN
        RETURN TRUE;
    END IF;

    -- 3. Invitation acceptance for MEMBER role
    IF p_role = 'MEMBER' THEN
        v_invitation_id := NULLIF(current_setting('app.current_invitation_id', true), '')::UUID;
        IF v_invitation_id IS NOT NULL THEN
            IF EXISTS (
                SELECT 1 FROM "organization_invitations"
                WHERE "id" = v_invitation_id
                  AND "organization_id" = p_org_id
                  AND lower("invited_email") = lower(NULLIF(current_setting('app.current_verified_email', true), ''))
                  AND "role" = 'MEMBER'
                  AND "expires_at" > CURRENT_TIMESTAMP
                  AND "revoked_at" IS NULL
                  AND ("accepted_at" IS NULL OR "accepted_by_user_id" = p_user_id)
            ) THEN
                RETURN TRUE;
            END IF;
        END IF;
    END IF;

    RETURN FALSE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

RESET ROLE;
