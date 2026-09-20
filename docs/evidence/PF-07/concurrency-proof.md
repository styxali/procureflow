# PF-07 Concurrency Proof — PostgreSQL Constraint Authority and Statement Atomicity

This document provides architectural analysis and empirical test proof of ProcureFlow's concurrency handling for organization creation.

---

## 1. Problem: The Check-Then-Act Race Condition

In distributed systems, a common anti-pattern is checking for entity existence before performing an insertion:

```typescript
// ANTI-PATTERN: Prone to TOCTOU race conditions
const existing = await this.prisma.organization.findUnique({ where: { slug } });
if (existing) {
  throw new ConflictException("Slug already taken");
}
await this.prisma.organization.create({ data: { name, slug } });
```

### Failure Mode Under High Concurrency
When two or more requests arrive simultaneously with the same slug across different Node.js process instances or event-loop ticks:

```
Process A                             Process B                             PostgreSQL
   │                                     │                                      │
   ├────── SELECT WHERE slug = 'acme' ───┼─────────────────────────────────────►│
   │                                     ├────── SELECT WHERE slug = 'acme' ────►│
   │◄───── (null - does not exist) ──────┼──────────────────────────────────────┤
   │                                     │◄───── (null - does not exist) ───────┤
   ├────── INSERT slug = 'acme' ─────────┼─────────────────────────────────────►│ (SUCCESS)
   │                                     ├────── INSERT slug = 'acme' ──────────►│ (UNIQUE VIOLATION)
   ▼                                     ▼                                      ▼
 HTTP 201                              500 Internal Server Error (or unhandled crash)
```

1. Both processes execute the `SELECT` query concurrently.
2. Neither process finds an existing record, so both proceed to execute `INSERT`.
3. The first insert succeeds.
4. The second insert fails at the database level. Because the application was designed around pre-checks, it fails to handle the low-level database error properly, often surfacing as an unhandled HTTP 500 error or application crash.

Furthermore, application-level in-memory locking does not function across horizontally scaled application replicas.

---

## 2. Solution: PostgreSQL Constraint Authority & Statement Atomicity

ProcureFlow eliminates check-then-act race conditions by making the database engine the authoritative concurrency arbiter:

```
Process A                             Process B                             PostgreSQL
   │                                     │                                      │
   ├────── INSERT slug = 'acme' ─────────┼─────────────────────────────────────►│ (Acquires tuple lock)
   │                                     ├────── INSERT slug = 'acme' ──────────►│ (Awaits lock)
   │◄───── 201 Created (Row inserted) ───┼──────────────────────────────────────┤
   │                                     │◄───── P2002 Unique Violation ────────┤
   ▼                                     ▼                                      ▼
 HTTP 201                              Catches P2002 -> Domain Conflict Error
                                       -> HTTP 409 Conflict
```

### Key Principles
1. **Single Direct INSERT:** `PrismaOrganizationRepository.create()` issues exactly one `this.prisma.organization.create()` statement. Zero pre-read queries (`findUnique`, `findFirst`, or `count`), zero upserts, and zero application-level transactions are executed.
2. **PostgreSQL 18 Unique Index:** The database schema enforces `CREATE UNIQUE INDEX "organizations_slug_key" ON "organizations"("slug")`. PostgreSQL performs unique index checking during statement execution under row-level exclusion locks.
3. **Structured Error Mapping:** When PostgreSQL rejects a conflicting insert with SQL state `23505` (`unique_violation`), Prisma wraps it in a `PrismaClientKnownRequestError` with code `P2002`.
4. **Resilient Error Conversion:** The persistence adapter inspects structured metadata:
   - `meta.driverAdapterError.cause.constraint.index === "organizations_slug_key"` (under Prisma 7 `@prisma/adapter-pg`)
   - `meta.target.includes("slug")` (under standard engine)
   and raises `OrganizationSlugConflictError(slug)`.
5. **Sanitized HTTP 409:** The controller catches `OrganizationSlugConflictError` and returns a clean HTTP 409 `ConflictException`.

---

## 3. Empirical Verification: Real PostgreSQL 18 Concurrency Drill

To rigorously prove concurrency safety, an automated concurrency test was executed against a real PostgreSQL 18 container in `apps/api/test/create-organization.e2e-spec.ts`.

### Test Implementation
```typescript
it("rejects concurrent creations with identical slug and allows exactly one creation", async () => {
  const payload = {
    name: "Concurrent Test Corp",
    slug: "concurrent-test-corp",
  };

  // Dispatch simultaneous parallel requests
  const [res1, res2] = await Promise.all([
    request(server).post("/v1/organizations").send(payload),
    request(server).post("/v1/organizations").send(payload),
  ]);

  const statuses = [res1.status, res2.status].sort();
  expect(statuses).toEqual([201, 409]);

  const successRes = res1.status === 201 ? res1 : res2;
  const conflictRes = res1.status === 409 ? res1 : res2;

  expect(successRes.body).toHaveProperty("id");
  expect(conflictRes.body).toMatchObject({
    statusCode: 409,
    error: "Conflict",
    message: 'Organization with slug "concurrent-test-corp" already exists.',
  });

  // Verify exactly one row was persisted in the PostgreSQL database
  const dbRows = await pgClient.query("SELECT * FROM organizations WHERE slug = $1", [
    payload.slug,
  ]);
  expect(dbRows.rows.length).toBe(1);
});
```

### Test Results
- **Simultaneous Requests:** 2
- **Response Statuses:** Sorted `[201, 409]`
- **Winner Response:** HTTP 201 with generated UUIDv7 `id` and ISO 8601 timestamps.
- **Loser Response:** HTTP 409 Conflict with sanitized error payload:
  ```json
  {
    "statusCode": 409,
    "error": "Conflict",
    "message": "Organization with slug \"concurrent-test-corp\" already exists."
  }
  ```
- **Authoritative Database State:** Exactly 1 row persisted in the `organizations` table.
- **Unhandled Exceptions:** 0
- **Process Crashes:** 0
