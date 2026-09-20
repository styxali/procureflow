# Migration Review: `20260919000000_init_organizations`

Review Date: 2026-09-19
Author: Ali (@styxali) (Migration Review)
Reviewer: Ali (@styxali) / Database Architecture Review

---

## 1. Migration Specification

- **File:** `packages/database/prisma/migrations/20260919000000_init_organizations/migration.sql`
- **Target Table:** `organizations`
- **Object Owner:** `procureflow_owner` (NOLOGIN schema/object owner)
- **Execution Role:** `procureflow_migrator` (LOGIN with `SET ROLE procureflow_owner`)
- **Operation:** Initial table creation, primary key, unique constraint, update trigger.

---

## 2. Invariant Checklist

| Check | Status | Verification Detail |
|---|---|---|
| **Role Ownership** | PASS | Migration executes under `SET ROLE procureflow_owner;`. Both table and trigger function are owned by `procureflow_owner`. |
| **Primary Key Default** | PASS | `DEFAULT uuidv7()` uses PostgreSQL 18 native time-ordered UUID generation. No extension required. |
| **Data Types** | PASS | `id UUID`, `slug VARCHAR(63)`, `name VARCHAR(200)`, `created_at TIMESTAMPTZ(6)`, `updated_at TIMESTAMPTZ(6)`. |
| **Nullability** | PASS | All columns are explicitly marked `NOT NULL`. |
| **Unique Constraint** | PASS | `CREATE UNIQUE INDEX "organizations_slug_key" ON "organizations"("slug");` enforces uniqueness at the database layer. |
| **Timestamp Precision** | PASS | Microsecond precision specified with `TIMESTAMPTZ(6)` and `DEFAULT CURRENT_TIMESTAMP`. |
| **`updated_at` Authority** | PASS | Database-owned via `BEFORE UPDATE` trigger `set_organizations_updated_at`. Prisma `@updatedAt` is deliberately omitted from schema to ensure single database-level authority. |
| **Destructive Statements** | PASS | Zero `DROP`, `TRUNCATE`, or `ALTER TABLE ... DROP COLUMN`. |
| **Unexpected Extensions** | PASS | Zero `CREATE EXTENSION` statements; relies purely on PostgreSQL 18 built-in functionality. |
| **Unexpected Grants** | PASS | Zero ad-hoc grants in migration SQL. Object grants are governed by role default privileges established in `01-init-roles-and-db.sh`. |

---

## 3. SQL Diff / Statement Audit

```sql
SET ROLE procureflow_owner;

CREATE TABLE "organizations" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "slug" VARCHAR(63) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "organizations_slug_key" ON "organizations"("slug");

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
```

---

## 4. Disposition

**APPROVED FOR COMMIT AND DEPLOYMENT.**
The migration establishes strict schema-level constraints, genuine `procureflow_owner` object ownership, and database-owned defaults without ORM coupling or non-standard extensions.
