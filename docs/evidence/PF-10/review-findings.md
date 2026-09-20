# PF-10 Engineering Review Findings

During implementation and testing of the PF-10 slice, the following potential vulnerabilities, edge cases, and deviations were evaluated:

1. **Prisma Migrator Role Retention on Migration**:
   - *Finding*: When executing `SET ROLE procureflow_owner;` in migration SQL, if `RESET ROLE;` is omitted, subsequent Prisma migration status tracking calls run as `procureflow_owner` rather than the connection role `procureflow_migrator`. This causes permission denial when updating `_prisma_migrations`.
   - *Impact*: Migration runner fails in deployment pipelines.

2. **Keycloak Readiness Port Discrepancy**:
   - *Finding*: Keycloak 26.7.4 defaults to serving management health endpoints on port 9000, whereas main HTTP endpoints are on port 8080. Using `/health/ready` on port 8080 caused wait timeouts.
   - *Impact*: Local compiled smoke container startup hangs or fails.

3. **Cross-Tenant Keyset Cursor Replay Attack**:
   - *Finding*: If an opaque cursor only contained `{ code }`, a client authenticated in Tenant B could replay a cursor obtained from Tenant A, potentially skipping records or revealing codes across tenants.
   - *Impact*: Keyset pagination boundary breach across tenants.

4. **Tenant Enumeration Oracle via Status Codes**:
   - *Finding*: If an unauthorized organization access returned HTTP 403 Forbidden while a missing organization returned HTTP 404 Not Found, attackers could enumerate valid organization UUIDs.
   - *Impact*: Information disclosure of organization existence.

5. **Silent Lowercasing vs Strict Rejection on Code**:
   - *Finding*: If DTO transforms `code` with `.toLowerCase()`, caller invalid inputs like `ACME` would silently become `acme` contrary to the strict validation requirement.
   - *Impact*: Inconsistent client contracts and unexpected data mutation.

6. **UUIDv4 vs UUIDv7 Parser Incompatibility**:
   - *Finding*: If `ParseUUIDPipe` is configured with `version: '4'`, valid PostgreSQL-native UUIDv7 values generated for Organizations will be rejected with HTTP 400.
   - *Impact*: Total breakage of Organization and Supplier routes when using native UUIDv7 IDs.
