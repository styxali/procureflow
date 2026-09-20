-- ==============================================================================
-- ProcureFlow Migration 20260919000000_init_organizations
-- Creates the authoritative organizations table with native UUIDv7 primary key,
-- unique slug constraint, and database-owned update trigger.
-- Owner role: procureflow_owner (NOLOGIN schema/object owner).
-- Executed by: procureflow_migrator (LOGIN with SET ROLE procureflow_owner).
-- ==============================================================================

SET ROLE procureflow_owner;

-- 1. Create organizations table
CREATE TABLE "organizations" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "slug" VARCHAR(63) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

-- 2. Create unique index for slug
CREATE UNIQUE INDEX "organizations_slug_key" ON "organizations"("slug");

-- 3. Database-owned updated_at trigger function
CREATE OR REPLACE FUNCTION update_organizations_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER set_organizations_updated_at
BEFORE UPDATE ON "organizations"
FOR EACH ROW
EXECUTE FUNCTION update_organizations_updated_at();

RESET ROLE;
