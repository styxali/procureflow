# PF-10 Red Phase: Pre-Implementation Failures

Before implementing PF-10, the repository was verified against the expected Supplier contracts to document the failing ("red") baseline.

## 1. Missing Supplier Routes
Attempting HTTP requests to Supplier endpoints:
- `POST /v1/organizations/01924512-4217-7359-9686-fb7c99fb1f2c/suppliers` -> HTTP 404 Cannot POST (Route not registered).
- `GET /v1/organizations/01924512-4217-7359-9686-fb7c99fb1f2c/suppliers` -> HTTP 404 Cannot GET (Route not registered).

## 2. Missing Module and Domain Elements
- `SuppliersModule` not imported in `AppModule`.
- `apps/api/src/suppliers/` did not exist; domain entity, repository port, cursor codec, and presentation DTOs were absent.

## 3. Schema Index Mismatch
In `packages/database/prisma/schema.prisma`, the uniqueness index on `Supplier` was mapped to:
- `@@unique([organizationId, code], map: "suppliers_organization_id_code_key")`
Expected canonical name per specification:
- `suppliers_organization_code_key`

## 4. Verification Check
Running `bash scripts/repository/verify.sh` failed if assertions requiring Supplier contracts or canonical index names were evaluated.
