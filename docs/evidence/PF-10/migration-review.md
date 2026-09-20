# PF-10 Migration Review: Unique Index Canonical Rename

## Migration Metadata
- **File**: `packages/database/prisma/migrations/20260922000000_rename_supplier_unique_index/migration.sql`
- **Execution Role**: `procureflow_owner` (via `SET ROLE procureflow_owner;`)
- **Connection Role**: `procureflow_migrator` (restored via `RESET ROLE;`)
- **Operation**: Metadata-only index rename

## SQL Script
```sql
-- Metadata-only forward migration to rename the Supplier unique constraint index
-- from suppliers_organization_id_code_key to suppliers_organization_code_key.
SET ROLE procureflow_owner;

ALTER INDEX "suppliers_organization_id_code_key"
RENAME TO "suppliers_organization_code_key";

RESET ROLE;
```

## Review & Safety Invariants
1. **Locking & Availability**:
   - `ALTER INDEX ... RENAME TO` is a catalog-only metadata update in PostgreSQL.
   - It acquires an `AccessExclusiveLock` on the index only for a brief fraction of a millisecond.
   - No table lock is held, no data backfill or reindexing occurs.
2. **Backward & Forward Compatibility**:
   - The unique constraint definition `(organization_id, code)` remains identical.
   - Foreign keys and RLS policies are unaffected.
   - Prisma schema updated to `@@unique([organizationId, code], map: "suppliers_organization_code_key")`.
3. **Role Hygiene**:
   - Includes `RESET ROLE;` to prevent the PostgreSQL connection from retaining `procureflow_owner` privileges when the migrator proceeds to record migration metadata into `_prisma_migrations`.
