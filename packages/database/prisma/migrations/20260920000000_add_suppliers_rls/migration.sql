-- ==============================================================================
-- ProcureFlow Migration 20260920000000_add_suppliers_rls
-- Creates the tenant-owned suppliers table with native UUIDv7 primary key,
-- foreign key to organizations, organization-scoped unique code constraint,
-- database-owned update trigger, and Row-Level Security (RLS) enforcement.
-- Owner role: procureflow_owner (NOLOGIN schema/object owner).
-- Executed by: procureflow_migrator (LOGIN with SET ROLE procureflow_owner).
-- Runtime role: procureflow_app (NOSUPERUSER, NOBYPASSRLS, non-owner).
-- ==============================================================================

SET ROLE procureflow_owner;

-- 1. Create suppliers table
CREATE TABLE "suppliers" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "code" VARCHAR(63) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "suppliers_pkey" PRIMARY KEY ("id")
);

-- 2. Create organization_id index
CREATE INDEX "suppliers_organization_id_idx" ON "suppliers"("organization_id");

-- 3. Create organization-scoped unique constraint for supplier code
CREATE UNIQUE INDEX "suppliers_organization_id_code_key" ON "suppliers"("organization_id", "code");

-- 4. Add foreign key to organizations
ALTER TABLE "suppliers"
    ADD CONSTRAINT "suppliers_organization_id_fkey"
    FOREIGN KEY ("organization_id")
    REFERENCES "organizations"("id")
    ON DELETE RESTRICT
    ON UPDATE CASCADE;

-- 5. Database-owned updated_at trigger function and trigger
CREATE OR REPLACE FUNCTION update_suppliers_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER set_suppliers_updated_at
BEFORE UPDATE ON "suppliers"
FOR EACH ROW
EXECUTE FUNCTION update_suppliers_updated_at();

-- 6. Explicit DML privileges for the restricted runtime role
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "suppliers" TO procureflow_app;

-- 7. Enable and force Row-Level Security on suppliers
ALTER TABLE "suppliers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "suppliers" FORCE ROW LEVEL SECURITY;

-- 8. Create tenant isolation policy targeting procureflow_app
CREATE POLICY "tenant_isolation_policy" ON "suppliers"
    FOR ALL
    TO procureflow_app
    USING (
        "organization_id" = NULLIF(current_setting('app.current_organization_id', true), '')::UUID
    )
    WITH CHECK (
        "organization_id" = NULLIF(current_setting('app.current_organization_id', true), '')::UUID
    );

RESET ROLE;
