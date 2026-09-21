-- ==============================================================================
-- ProcureFlow Migration 20260924000000_add_idempotency_audit
-- Adds idempotency_records and audit_log_entries tables with Row-Level Security.
-- idempotency_records: IN_PROGRESS → COMPLETED lifecycle, scoped per
-- (organization, actor, operation, key_hash). 24-hour replay window.
-- Expired keys reclaimed via supersession: mark old execution superseded, INSERT new.
-- audit_log_entries: Append-only (SELECT, INSERT). Explicitly REVOKE UPDATE, DELETE.
-- Owner role: procureflow_owner (NOLOGIN schema/object owner).
-- Executed by: procureflow_migrator (LOGIN with SET ROLE procureflow_owner).
-- ==============================================================================

SET ROLE procureflow_owner;

-- =============================================================================
-- 1. idempotency_records table
-- =============================================================================
CREATE TABLE "idempotency_records" (
    "id"                   UUID           NOT NULL DEFAULT uuidv7(),
    "organization_id"      UUID           NOT NULL,
    "actor_user_id"        UUID           NOT NULL,
    "operation"            VARCHAR(100)   NOT NULL,
    "key_hash"             CHAR(64)       NOT NULL,
    "request_fingerprint"  CHAR(64)       NOT NULL,
    "status"               VARCHAR(20)    NOT NULL DEFAULT 'IN_PROGRESS',
    "response_status_code" SMALLINT,
    "response_body"        JSONB,
    "completed_at"         TIMESTAMPTZ(6),
    "expires_at"           TIMESTAMPTZ(6) NOT NULL,
    "superseded_at"        TIMESTAMPTZ(6),
    "superseded_by_id"     UUID,
    "created_at"           TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at"           TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "idempotency_records_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "idempotency_records_status_check" CHECK ("status" IN ('IN_PROGRESS', 'COMPLETED'))
);

-- 1a. Scoped uniqueness: exactly one non-superseded execution per (org, actor, operation, key_hash)
CREATE UNIQUE INDEX "idempotency_records_scope_key"
    ON "idempotency_records" ("organization_id", "actor_user_id", "operation", "key_hash")
    WHERE "superseded_at" IS NULL;

-- 1b. Expiry lookup index
CREATE INDEX "idempotency_records_expires_at_idx"
    ON "idempotency_records" ("expires_at");

-- 1c. Organization lookup index
CREATE INDEX "idempotency_records_organization_id_idx"
    ON "idempotency_records" ("organization_id");

-- 1d. Foreign keys
ALTER TABLE "idempotency_records"
    ADD CONSTRAINT "idempotency_records_organization_id_fkey"
    FOREIGN KEY ("organization_id")
    REFERENCES "organizations"("id")
    ON DELETE RESTRICT
    ON UPDATE CASCADE;

ALTER TABLE "idempotency_records"
    ADD CONSTRAINT "idempotency_records_actor_user_id_fkey"
    FOREIGN KEY ("actor_user_id")
    REFERENCES "users"("id")
    ON DELETE RESTRICT
    ON UPDATE CASCADE;

ALTER TABLE "idempotency_records"
    ADD CONSTRAINT "idempotency_records_superseded_by_id_fkey"
    FOREIGN KEY ("superseded_by_id")
    REFERENCES "idempotency_records"("id")
    ON DELETE SET NULL
    ON UPDATE CASCADE;

-- 1e. updated_at trigger
CREATE OR REPLACE FUNCTION update_idempotency_records_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER set_idempotency_records_updated_at
BEFORE UPDATE ON "idempotency_records"
FOR EACH ROW
EXECUTE FUNCTION update_idempotency_records_updated_at();

-- 1f. Grant DML privileges (SELECT, INSERT, UPDATE)
-- No DELETE - historical executions are never deleted, only superseded.
GRANT SELECT, INSERT, UPDATE ON TABLE "idempotency_records" TO procureflow_app;

-- Explicitly revoke inherited DELETE privilege from default privileges.
REVOKE DELETE ON TABLE "idempotency_records" FROM procureflow_app;

-- 1g. Enable and force Row Level Security
ALTER TABLE "idempotency_records" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "idempotency_records" FORCE ROW LEVEL SECURITY;

-- 1h. RLS policies — scoped to current organization + current user
CREATE POLICY "idempotency_select_policy" ON "idempotency_records"
    FOR SELECT
    TO procureflow_app, procureflow_owner
    USING (
        "organization_id" = NULLIF(current_setting('app.current_organization_id', true), '')::UUID
        AND "actor_user_id" = NULLIF(current_setting('app.current_user_id', true), '')::UUID
    );

CREATE POLICY "idempotency_insert_policy" ON "idempotency_records"
    FOR INSERT
    TO procureflow_app, procureflow_owner
    WITH CHECK (
        "organization_id" = NULLIF(current_setting('app.current_organization_id', true), '')::UUID
        AND "actor_user_id" = NULLIF(current_setting('app.current_user_id', true), '')::UUID
    );

CREATE POLICY "idempotency_update_policy" ON "idempotency_records"
    FOR UPDATE
    TO procureflow_app, procureflow_owner
    USING (
        "organization_id" = NULLIF(current_setting('app.current_organization_id', true), '')::UUID
        AND "actor_user_id" = NULLIF(current_setting('app.current_user_id', true), '')::UUID
    )
    WITH CHECK (
        "organization_id" = NULLIF(current_setting('app.current_organization_id', true), '')::UUID
        AND "actor_user_id" = NULLIF(current_setting('app.current_user_id', true), '')::UUID
    );

-- =============================================================================
-- 2. audit_log_entries table
-- =============================================================================
CREATE TABLE "audit_log_entries" (
    "id"                     UUID           NOT NULL DEFAULT uuidv7(),
    "organization_id"        UUID           NOT NULL,
    "actor_user_id"          UUID           NOT NULL,
    "action"                 VARCHAR(100)   NOT NULL,
    "resource_type"          VARCHAR(100)   NOT NULL,
    "resource_id"            UUID           NOT NULL,
    "metadata"               JSONB          NOT NULL DEFAULT '{}',
    "idempotency_record_id"  UUID,
    "created_at"             TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_log_entries_pkey" PRIMARY KEY ("id")
);

-- 2a. Organization lookup index
CREATE INDEX "audit_log_entries_organization_id_idx"
    ON "audit_log_entries" ("organization_id");

-- 2b. Resource lookup index
CREATE INDEX "audit_log_entries_resource_idx"
    ON "audit_log_entries" ("resource_type", "resource_id");

-- 2c. Foreign keys
ALTER TABLE "audit_log_entries"
    ADD CONSTRAINT "audit_log_entries_organization_id_fkey"
    FOREIGN KEY ("organization_id")
    REFERENCES "organizations"("id")
    ON DELETE RESTRICT
    ON UPDATE CASCADE;

ALTER TABLE "audit_log_entries"
    ADD CONSTRAINT "audit_log_entries_actor_user_id_fkey"
    FOREIGN KEY ("actor_user_id")
    REFERENCES "users"("id")
    ON DELETE RESTRICT
    ON UPDATE CASCADE;

-- FK to idempotency_records with ON DELETE RESTRICT:
-- Idempotency executions are never deleted (only superseded), so audit entries
-- permanently reference their original execution. Historical linkage is durable.
ALTER TABLE "audit_log_entries"
    ADD CONSTRAINT "audit_log_entries_idempotency_record_id_fkey"
    FOREIGN KEY ("idempotency_record_id")
    REFERENCES "idempotency_records"("id")
    ON DELETE RESTRICT
    ON UPDATE CASCADE;

-- 2d. Append-only: SELECT and INSERT only. Explicitly no UPDATE, no DELETE.
GRANT SELECT, INSERT ON TABLE "audit_log_entries" TO procureflow_app;

-- Explicitly revoke any inherited UPDATE/DELETE privileges on audit_log_entries.
REVOKE UPDATE, DELETE ON TABLE "audit_log_entries" FROM procureflow_app;

-- 2e. Enable and force Row Level Security
ALTER TABLE "audit_log_entries" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "audit_log_entries" FORCE ROW LEVEL SECURITY;

-- 2f. RLS policies — any org member can read audit; only current user can append
CREATE POLICY "audit_select_policy" ON "audit_log_entries"
    FOR SELECT
    TO procureflow_app, procureflow_owner
    USING (
        "organization_id" = NULLIF(current_setting('app.current_organization_id', true), '')::UUID
        AND EXISTS (
            SELECT 1 FROM "organization_memberships"
            WHERE "organization_id" = "audit_log_entries"."organization_id"
              AND "user_id" = NULLIF(current_setting('app.current_user_id', true), '')::UUID
        )
    );

CREATE POLICY "audit_insert_policy" ON "audit_log_entries"
    FOR INSERT
    TO procureflow_app, procureflow_owner
    WITH CHECK (
        "organization_id" = NULLIF(current_setting('app.current_organization_id', true), '')::UUID
        AND "actor_user_id" = NULLIF(current_setting('app.current_user_id', true), '')::UUID
    );

-- No UPDATE or DELETE policies: append-only by design.

RESET ROLE;
