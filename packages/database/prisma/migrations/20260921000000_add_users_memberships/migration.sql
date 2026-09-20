-- ==============================================================================
-- ProcureFlow Migration 20260921000000_add_users_memberships
-- Creates users and organization_memberships tables with native UUIDv7 primary keys,
-- foreign keys to organizations and users (ON DELETE RESTRICT ON UPDATE CASCADE),
-- database-owned update triggers, role-level security, and explicit grants.
-- Owner role: procureflow_owner (NOLOGIN schema/object owner).
-- Executed by: procureflow_migrator (LOGIN with SET ROLE procureflow_owner).
-- Runtime role: procureflow_app (NOSUPERUSER, NOBYPASSRLS, non-owner).
-- ==============================================================================

SET ROLE procureflow_owner;

-- 1. Create OrganizationRole enum
CREATE TYPE "OrganizationRole" AS ENUM ('OWNER', 'MEMBER');

-- 2. Create users table
CREATE TABLE "users" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "auth_issuer" VARCHAR(500) NOT NULL,
    "auth_subject" VARCHAR(255) NOT NULL,
    "email" VARCHAR(255),
    "display_name" VARCHAR(200),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- 3. Create unique index on auth_issuer and auth_subject
CREATE UNIQUE INDEX "users_auth_issuer_auth_subject_key" ON "users"("auth_issuer", "auth_subject");

-- 4. Create organization_memberships table
CREATE TABLE "organization_memberships" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "OrganizationRole" NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organization_memberships_pkey" PRIMARY KEY ("id")
);

-- 5. Create unique constraint and lookup indexes
CREATE UNIQUE INDEX "organization_memberships_organization_id_user_id_key" ON "organization_memberships"("organization_id", "user_id");
CREATE INDEX "organization_memberships_user_id_idx" ON "organization_memberships"("user_id");
CREATE INDEX "organization_memberships_organization_id_idx" ON "organization_memberships"("organization_id");

-- 6. Add foreign keys with ON DELETE RESTRICT ON UPDATE CASCADE
ALTER TABLE "organization_memberships"
    ADD CONSTRAINT "organization_memberships_organization_id_fkey"
    FOREIGN KEY ("organization_id")
    REFERENCES "organizations"("id")
    ON DELETE RESTRICT
    ON UPDATE CASCADE;

ALTER TABLE "organization_memberships"
    ADD CONSTRAINT "organization_memberships_user_id_fkey"
    FOREIGN KEY ("user_id")
    REFERENCES "users"("id")
    ON DELETE RESTRICT
    ON UPDATE CASCADE;

-- 7. Database-owned updated_at trigger functions and triggers
CREATE OR REPLACE FUNCTION update_users_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER set_users_updated_at
BEFORE UPDATE ON "users"
FOR EACH ROW
EXECUTE FUNCTION update_users_updated_at();

CREATE OR REPLACE FUNCTION update_organization_memberships_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER set_organization_memberships_updated_at
BEFORE UPDATE ON "organization_memberships"
FOR EACH ROW
EXECUTE FUNCTION update_organization_memberships_updated_at();

-- 8. Explicit DML privileges for the restricted runtime role
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "users" TO procureflow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "organization_memberships" TO procureflow_app;

-- 9. Enable and force Row-Level Security on users
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "users" FORCE ROW LEVEL SECURITY;

CREATE POLICY "user_isolation_policy" ON "users"
    FOR ALL
    TO procureflow_app
    USING (
        (
            "auth_issuer" = NULLIF(current_setting('app.current_auth_issuer', true), '')
            AND "auth_subject" = NULLIF(current_setting('app.current_auth_subject', true), '')
        )
        OR (
            "id" = NULLIF(current_setting('app.current_user_id', true), '')::UUID
        )
    )
    WITH CHECK (
        "auth_issuer" = NULLIF(current_setting('app.current_auth_issuer', true), '')
        AND "auth_subject" = NULLIF(current_setting('app.current_auth_subject', true), '')
    );

-- 10. Security definer function for membership authorization
CREATE OR REPLACE FUNCTION can_insert_membership(p_org_id UUID, p_user_id UUID, p_role "OrganizationRole")
RETURNS BOOLEAN AS $$
BEGIN
    -- Only the current authenticated user can have a membership inserted for them
    IF p_user_id IS DISTINCT FROM NULLIF(current_setting('app.current_user_id', true), '')::UUID THEN
        RETURN FALSE;
    END IF;

    -- Initial OWNER creation in the same workflow: organization currently has no memberships
    IF p_role = 'OWNER' AND NOT EXISTS (
        SELECT 1 FROM "organization_memberships" WHERE "organization_id" = p_org_id
    ) THEN
        RETURN TRUE;
    END IF;

    -- Management by existing OWNER of the organization
    IF EXISTS (
        SELECT 1 FROM "organization_memberships"
        WHERE "organization_id" = p_org_id
          AND "user_id" = p_user_id
          AND "role" = 'OWNER'
    ) THEN
        RETURN TRUE;
    END IF;

    RETURN FALSE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 11. Enable and force Row-Level Security on organization_memberships
ALTER TABLE "organization_memberships" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "organization_memberships" FORCE ROW LEVEL SECURITY;

CREATE POLICY "membership_isolation_policy" ON "organization_memberships"
    FOR ALL
    TO procureflow_app
    USING (
        "user_id" = NULLIF(current_setting('app.current_user_id', true), '')::UUID
    )
    WITH CHECK (
        can_insert_membership("organization_id", "user_id", "role")
    );

RESET ROLE;
