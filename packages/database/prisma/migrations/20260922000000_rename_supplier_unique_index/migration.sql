-- ==============================================================================
-- ProcureFlow Migration 20260922000000_rename_supplier_unique_index
-- Metadata-only forward migration renaming the organization-scoped unique supplier
-- code index to the canonical contract name 'suppliers_organization_code_key'.
-- Preserves existing table schema, constraints, and uuidv7() defaults.
-- Owner role: procureflow_owner (NOLOGIN schema/object owner).
-- Executed by: procureflow_migrator (LOGIN with SET ROLE procureflow_owner).
-- ==============================================================================

SET ROLE procureflow_owner;

ALTER INDEX "suppliers_organization_id_code_key"
RENAME TO "suppliers_organization_code_key";

RESET ROLE;
