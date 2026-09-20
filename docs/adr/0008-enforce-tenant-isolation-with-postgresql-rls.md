# ADR-0008: Enforce Tenant Isolation with PostgreSQL Row-Level Security (RLS)

* **Status:** Accepted
* **Date:** 2026-09-20
* **Decision owner:** Ali (@styxali)

---

## 1. Context and Problem Statement

ProcureFlow is a multi-tenant B2B procurement platform where organizations manage suppliers, purchase requisitions, orders, and contracts. Multi-tenancy requires absolute data isolation between tenant organizations: one tenant must never be able to observe, modify, or delete another tenant's business records under any operational circumstances.

In conventional multi-tenant architectures, developers often rely entirely on application-level filtering (e.g., adding `WHERE organization_id = :tenantId` to ORM queries or persistence repositories). While application predicates are necessary for query optimization and intent, they are fundamentally insufficient as a solitary security boundary:
1. **Human Developer Error:** A developer, junior engineer, or AI assistant can easily omit a `where: { organizationId }` filter in a single repository method, custom query, bulk update, report generation, or batch processing script.
2. **Framework & ORM Vulnerabilities:** Object-relational mappers and raw query helpers can bypass filters during relations traversal, eager loading, cascading operations, or unconstrained queries.
3. **Catastrophic Failure Mode:** In an application-predicate-only architecture, a single missing predicate results in global tenant data exposure across the entire organization.

To achieve defense-in-depth, ProcureFlow requires tenant isolation to be enforced directly within PostgreSQL itself as an unbreakable database-level invariant.

---

## 2. Decision Drivers

1. **Database as the Ultimate Authority:**
   - Security boundaries must not depend on the discipline or memory of application developers.
   - The database engine itself must reject cross-tenant reads, writes, updates, and deletes regardless of the application query formulation.
2. **Restricted Runtime Application Identity:**
   - The API runtime database connection (`procureflow_app`) must operate under least privilege: `NOSUPERUSER`, `NOCREATEDB`, `NOCREATEROLE`, and critically `NOBYPASSRLS`.
   - The runtime role must never own tenant-owned tables (such as `suppliers`), preventing implicit table-owner RLS bypass.
3. **Mandatory FORCE ROW LEVEL SECURITY:**
   - By default in PostgreSQL, table owners can bypass RLS policies unless `FORCE ROW LEVEL SECURITY` is applied. Even though `procureflow_app` is not the owner, `FORCE ROW LEVEL SECURITY` is strictly enforced to guarantee no future ownership transfer or privilege widening can inadvertently bypass security policies.
4. **Transaction-Local Tenant Context:**
   - PostgreSQL connection pools (such as PgBouncer or local `pg.Pool` instances) reuse physical connections across multiple incoming HTTP requests.
   - Any session-global state (e.g., `SET app.current_organization_id = ...`) poses an existential risk of cross-request tenant leakage if a connection is returned to the pool without explicit reset.
   - Tenant context must be strictly transaction-local (`set_config(..., ..., true)` with `is_local = true`), guaranteed by PostgreSQL to revert upon transaction commit or rollback.
5. **Clear Separation of Concerns:**
   - PostgreSQL RLS answers: *Which organization's rows may this database transaction access?*
   - PostgreSQL RLS does **not** answer: *Is the current human user an authenticated and authorized member of that organization?*
   - Identity verification, OIDC tokens, and organization memberships are distinct security layers scheduled for subsequent implementation.
   - Consequently, PF-08 must not expose unauthenticated supplier HTTP routes or controllers.

---

## 3. Decision

We implement tenant isolation for tenant-owned business entities, starting with `Supplier`, using PostgreSQL Row-Level Security (RLS) and transaction-local context management.

```
Incoming Request with Verified Organization Identity
  │
  ▼
runInTenantTransaction(client, organizationId, operation)
  │
  ├─► Starts Prisma Interactive Transaction (isolated physical connection)
  │
  ├─► Sets Transaction-Local Setting:
  │   SELECT set_config('app.current_organization_id', organizationId, true)
  │   (is_local = true: reverts automatically on commit or rollback)
  │
  ├─► Executes Business Operation with tx (TransactionClient):
  │   tx.supplier.findMany() / tx.supplier.create(...)
  │   (Context and queries execute strictly on the same connection)
  │
  └─► PostgreSQL Engine Evaluates RLS Policy:
      USING (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::UUID)
      WITH CHECK (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::UUID)
```

### A. Database Role Architecture
- **Schema & Table Owner (`procureflow_owner`):** `NOLOGIN` role that owns the database, public schema, tables, and trigger functions.
- **Migration Authority (`procureflow_migrator`):** `LOGIN` role used exclusively by migration tooling (`prisma migrate deploy`). Holds `GRANT procureflow_owner TO procureflow_migrator` and executes migrations under `SET ROLE procureflow_owner; ... RESET ROLE;`.
- **Runtime Application Identity (`procureflow_app`):** `LOGIN` role used exclusively by the NestJS API at runtime. Configured with:
  ```sql
  CREATE ROLE procureflow_app WITH LOGIN PASSWORD '...'
    NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  ```
  `procureflow_app` is granted `USAGE ON SCHEMA public` and `SELECT, INSERT, UPDATE, DELETE ON TABLE "suppliers"`. It does not own `suppliers` and has no DDL authority.

### B. Tenant-Owned Entity: Supplier
The `Supplier` model is introduced with UUIDv7 primary keys, foreign key to `organizations` with `ON DELETE RESTRICT ON UPDATE CASCADE`, bounded strings (`code: VARCHAR(63)`, `name: VARCHAR(200)`), organization-scoped uniqueness (`@@unique([organizationId, code])`), and an index on `organizationId`. Deleting an organization is restricted while suppliers exist to prevent unintended cascading deletion of tenant business records.

Database update triggers (`update_suppliers_updated_at`) remain the database timestamp authority, preserving the established pattern from PF-05.

### C. Row-Level Security Policy Specification
Row-Level Security is enabled and forced on `suppliers`:
```sql
ALTER TABLE "suppliers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "suppliers" FORCE ROW LEVEL SECURITY;

CREATE POLICY "tenant_isolation_policy" ON "suppliers"
    FOR ALL
    TO procureflow_app
    USING (
        "organization_id" = NULLIF(current_setting('app.current_organization_id', true), '')::UUID
    )
    WITH CHECK (
        "organization_id" = NULLIF(current_setting('app.current_organization_id', true), '')::UUID
    );
```

**Key Policy Properties:**
1. **Targeted Role:** The policy specifically targets `procureflow_app`, ensuring the runtime identity is bound by this rule.
2. **Missing Context Protection:** When `app.current_organization_id` has not been set, `current_setting(..., true)` returns `NULL` rather than raising an error. `NULLIF(NULL, '')` is `NULL`, casting to `NULL::UUID`, which makes `"organization_id" = NULL` evaluate to `unknown` (falsy). Direct queries outside a tenant transaction return zero rows for `SELECT` and throw an RLS policy violation error for `INSERT`.
3. **Cross-Tenant Write Protection:** The `WITH CHECK` clause strictly validates that any inserted or updated row's `organization_id` matches the transaction setting, preventing an active Tenant A context from writing records attributed to Tenant B.

### D. Narrow Shared Database Helper: `runInTenantTransaction`
Exported from `@procureflow/database`:
```typescript
export async function runInTenantTransaction<T>(
  client: TenantTransactionClient,
  organizationId: string,
  operation: (tx: Prisma.TransactionClient) => Promise<T>,
  options?: TenantTransactionOptions,
): Promise<T>
```
**Invariants:**
- Validates that `organizationId` is a non-empty string.
- Uses Prisma interactive transaction (`client.$transaction`).
- Uses parameterized SQL `tx.$queryRaw(Prisma.sql`SELECT set_config('app.current_organization_id', ${organizationId.trim()}, true)`)`.
- The third argument (`true`) marks the configuration as transaction-local (`is_local = true`).
- The operation callback receives and executes exclusively on the `tx` client.
- No session-global `SET` statements.
- No second connection or out-of-band execution.

### E. Organizations Table Remains Unscoped
`Organization` is the tenant root and bootstrap entity. Applying RLS to `organizations` would prevent the runtime application from bootstrapping or resolving organization identity prior to establishing tenant context. RLS is applied exclusively to tenant-owned business entities (`suppliers` and future child entities).

### F. No Supplier HTTP Endpoint in PF-08
Because RLS enforces *which tenant data is accessible* but does not authenticate *who the user is*, exposing a public HTTP endpoint for suppliers prior to authentication and organization membership verification would create an unauthenticated data modification vector. Supplier HTTP presentation, application service, and controller are deferred to subsequent issues with integrated authentication.

---

## 4. Consequences

### Positive
- **Guaranteed Isolation:** Cross-tenant reads and writes are physically rejected at the PostgreSQL engine level. Even if an application query completely omits `where: { organizationId }`, the database engine enforces tenant boundaries.
- **Leakage Immunity:** Connection pooling cannot cause tenant context leakage because `set_config` with `is_local = true` is tied strictly to the lifetime of the transaction.
- **Uniqueness Scoped to Tenant:** The composite unique constraint `(organizationId, code)` permits different tenants to use identical supplier codes (e.g., `acme`) without conflict, while preventing duplicates within the same tenant.
- **Zero Framework Leakage:** The transaction helper is housed within `@procureflow/database`, maintaining clean architectural boundaries.

### Negative / Trade-offs
- **Interactive Transaction Overhead:** Every tenant-scoped database query must execute within an interactive transaction block (`runInTenantTransaction`), which holds a dedicated pooled connection for the duration of the callback.
- **Discipline Required for Infrastructure Adapters:** Future repositories must accept or pass the transaction client (`tx`) to ensure queries execute on the connection that holds the tenant setting.
