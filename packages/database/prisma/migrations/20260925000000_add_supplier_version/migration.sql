-- ==============================================================================
-- ProcureFlow Migration 20260925000000_add_supplier_version
-- Adds version column to suppliers table for optimistic concurrency control.
-- Owner role: procureflow_owner (NOLOGIN schema/object owner).
-- Executed by: procureflow_migrator (LOGIN with SET ROLE procureflow_owner).
-- ==============================================================================

SET ROLE procureflow_owner;

ALTER TABLE suppliers
ADD COLUMN version INTEGER NOT NULL DEFAULT 1;

-- Add constraint to ensure version is always positive
ALTER TABLE suppliers
ADD CONSTRAINT chk_supplier_version_positive CHECK (version > 0);

RESET ROLE;
