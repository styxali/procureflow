# PF-10 Keyset Pagination Proof

## Design Invariants
1. **Ordering**: Deterministic `code ASC`.
2. **Bounds**: `limit` must be an integer in `[1, 100]`. Default is `20`.
3. **Over-fetch Strategy**: Queries fetch `take: limit + 1`.
   - If `items.length > limit`, slice to `items.slice(0, limit)`.
   - The `nextCursor` is derived from the last element of the returned slice: `{ version: 1, organizationId, code: lastItem.code }`.
   - If `items.length <= limit`, `nextCursor` is `null`.
4. **Cursor Encoding**: Base64URL encoded JSON with strict 3-property schema:
   ```json
   {
     "version": 1,
     "organizationId": "<route-uuid>",
     "code": "<supplier-code>"
   }
   ```

## Empirical Verification
In `apps/api/test/suppliers.e2e-spec.ts`:
- **Seeded Dataset**: 25 suppliers (`supplier-01` through `supplier-25`).
- **Page 1 (`limit=10`)**:
  - Receives 10 items (`supplier-01` .. `supplier-10`).
  - `pageInfo.nextCursor` is a valid opaque string.
- **Page 2 (`limit=10`, cursor=page1.nextCursor)**:
  - Receives 10 items (`supplier-11` .. `supplier-20`).
  - Zero overlap with Page 1; deterministic progression.
  - `pageInfo.nextCursor` is valid.
- **Page 3 (`limit=10`, cursor=page2.nextCursor)**:
  - Receives final 5 items (`supplier-21` .. `supplier-25`).
  - `pageInfo.nextCursor` is `null`.

## Cross-Tenant Cursor Rejection
When a cursor generated for Org A is supplied to Org B (`GET /v1/organizations/:orgBId/suppliers?cursor=<cursor-for-A>`):
- The cursor decoder detects `cursor.organizationId !== route.organizationId`.
- Fails closed immediately before any database query:
  - HTTP 400 Bad Request
  - `{"statusCode":400,"error":"Bad Request","message":"Invalid supplier cursor."}`
