# PF-13 Starting State

- Captured: 2026-09-21T18:27:09Z
- Base main SHA: c67eb24faeaa62bd5b4741b76c0e90734563737d
- Branch SHA: c67eb24faeaa62bd5b4741b76c0e90734563737d
- Node: v25.6.0
- pnpm: 11.15.1
- PF-12 is merged and post-merge verified.
- Supplier create/list are authenticated, authorized, tenant-scoped, and forced-RLS protected.
- Supplier creation is idempotent and append-only audited.
- Supplier update does not yet exist.
- Supplier has no explicit optimistic concurrency version contract yet.
- Durable supplier events/outbox are intentionally deferred.
