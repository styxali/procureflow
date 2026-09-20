# PF-08 Database Role Metadata Proof

## Role Properties Verification

Verified in `packages/database/test/supplier-rls.e2e-spec.ts` under Section A:

### 1. Runtime Application Role (`procureflow_app`)
Query:
```sql
SELECT rolname, rolsuper, rolbypassrls, rolcreaterole, rolcreatedb
FROM pg_roles
WHERE rolname = 'procureflow_app';
```
Results:
- `rolname`: `procureflow_app`
- `rolsuper`: `false` (Non-superuser)
- `rolbypassrls`: `false` (NOBYPASSRLS — cannot bypass Row-Level Security policies)
- `rolcreaterole`: `false`
- `rolcreatedb`: `false`

### 2. Table Ownership
Query:
```sql
SELECT schemaname, tablename, tableowner
FROM pg_tables
WHERE schemaname = 'public' AND tablename = 'suppliers';
```
Results:
- `schemaname`: `public`
- `tablename`: `suppliers`
- `tableowner`: `procureflow_owner` (NOT `procureflow_app`)

### 3. Migrator Role (`procureflow_migrator`)
Query:
```sql
SELECT r.rolname, m.rolname AS member_of
FROM pg_roles r
JOIN pg_auth_members am ON r.oid = am.member
JOIN pg_roles m ON am.roleid = m.oid
WHERE r.rolname = 'procureflow_migrator';
```
Results:
- `rolname`: `procureflow_migrator`
- `member_of`: `procureflow_owner`
- Migrations apply DDL under `SET ROLE procureflow_owner;` and reset back to `RESET ROLE;`.

### Conclusion
`procureflow_app` possesses zero mechanism to bypass Row-Level Security:
- It is not a superuser (`rolsuper = false`).
- It lacks bypassrls privilege (`rolbypassrls = false`).
- It does not own the `suppliers` table (`tableowner = procureflow_owner`).
- `FORCE ROW LEVEL SECURITY` is enabled on `suppliers`.
