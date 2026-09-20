# PF-10 Implementation Notes

## Architecture & Design
The Supplier subsystem is structured into four clean hexagonal layers under `apps/api/src/suppliers/`:

1. **Domain (`domain/`)**:
   - `Supplier`: Domain entity holding `id`, `organizationId`, `code`, `name`, `createdAt`, `updatedAt`.
   - Domain errors: `SupplierCodeConflictError`, `InvalidSupplierCursorError`, `OrganizationAccessDeniedError`.
   - Free of framework and ORM dependencies.

2. **Infrastructure (`infrastructure/`)**:
   - `SupplierCursorCodec`: Stateless encoder/decoder for keyset pagination cursors. Encodes strictly `{ version: 1, organizationId, code }` to Base64URL. Fails closed on any schema aberration, invalid UUID, non-lowercase code, or organization mismatch.
   - `PrismaSupplierRepository`: Implements `SupplierRepository` port. Routes all database queries through `TenantAccessService.runInAuthorizedTenantTransaction`. Does not expose `Prisma.TransactionClient` to the application layer. Defense-in-depth: explicitly passes `organizationId` in data and where clauses alongside PostgreSQL RLS. Translates P2002 violations only when `target` matches the canonical unique index. Maps `OrganizationMembershipRequiredError` to domain-safe `OrganizationAccessDeniedError`.

3. **Application (`application/`)**:
   - `SupplierRepository`: Application port interface and DI symbol `SUPPLIER_REPOSITORY`.
   - `CreateSupplierService`: Validates business requirements and delegates to `SupplierRepository.create()`.
   - `ListSuppliersService`: Coordinates cursor decoding, repository query with `limit + 1`, and cursor generation for the next page.

4. **Presentation (`presentation/`)**:
   - `CreateSupplierDto`: Validates `code` (2-63 chars, ASCII lowercase letters/digits, single hyphen separator, no consecutive or leading/trailing hyphens) and `name` (trimmed, 2-200 chars). Rejects unexpected properties globally.
   - `ListSuppliersQueryDto`: Validates optional `limit` (integer 1-100, default 20) and optional opaque `cursor` string.
   - `SupplierResponseDto`: Explicit mappers `toSupplierResponse` and `toListSuppliersResponse` ensuring internal Prisma and database details are never returned.
   - `SuppliersController`: Protected by `@UseGuards(JwtAuthGuard)`. Accepts route `:organizationId` validated by `new ParseUUIDPipe()` (supports UUIDv7). Maps domain exceptions to standard HTTP error responses (409 Conflict, 404 Not Found, 400 Bad Request).

5. **Database Migration**:
   - Canonical migration `20260922000000_rename_supplier_unique_index/migration.sql` renames `suppliers_organization_id_code_key` to `suppliers_organization_code_key` via metadata-only `ALTER INDEX ... RENAME TO`.
   - Includes `RESET ROLE;` after `SET ROLE procureflow_owner;` to preserve role hygiene under Prisma migrator.
