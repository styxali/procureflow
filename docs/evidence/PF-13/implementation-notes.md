# PF-13 Implementation Notes

## Production paths touched

- `apps/api/src/idempotency/application/request-fingerprint.ts`
  - update fingerprint strengthened with operation + tenant + supplier + expectedVersion + patch presence semantics
- `apps/api/src/suppliers/infrastructure/prisma-supplier.repository.ts`
  - PATCH idempotency fingerprint wiring
  - atomic versioned update predicate maintained
  - update-path unique conflict mapping parity
  - audit metadata limited to `changedFields`, `fromVersion`, `toVersion`

## Test coverage additions

- `apps/api/test/suppliers.e2e-spec.ts`
  - PATCH-specific authorization/tenant isolation proofs
  - true concurrent PATCH race proofs for:
    - `{200,412}` with different keys
    - `{200,200}` with same key + identical request
- `apps/api/src/suppliers/application/update-supplier.service.spec.ts`
  - idempotency-key validation branches covered
- `apps/api/src/suppliers/presentation/update-supplier.dto.spec.ts`
  - update DTO validation branches fully covered
- `apps/api/src/suppliers/infrastructure/prisma-supplier.repository.spec.ts`
  - update-path P2002 metadata/constraint branches covered

## CI/smoke compatibility fixes

- `scripts/api/smoke-compiled.mjs`
  - updated PATCH `If-Match` headers to strict strong quoted form (e.g. `"1"`)
  - aligned PATCH code update payload with lowercase supplier-code contract

## Housekeeping

- Removed obsolete backup file:
  - `apps/api/src/suppliers/presentation/suppliers.controller.ts.backup`

## Out-of-scope in PF-13

- No migration privilege expansion shortcuts.
- No RLS bypass or runtime privilege escalation.
- No new idempotency mechanism beyond PF-12 infrastructure.
