# PF-12 Starting State

- Captured: 2026-09-21T00:02:04Z
- Base main SHA: bcb97af33b9acffe2c33009bd578c32735c9dc6c
- Branch SHA: bcb97af33b9acffe2c33009bd578c32735c9dc6c
- Node: v25.6.0
- pnpm: 11.15.1
- PF-11 is merged and post-merge verified.
- Supplier creation is authenticated, OWNER-authorized, tenant-scoped, and forced-RLS protected.
- Membership invitations and MEMBER/OWNER permission behavior are established.
- Supplier creation is not yet safe to retry after an ambiguous HTTP outcome.
- No durable business audit record exists for Supplier creation.
- Historical Step 12 is design input; current repository versions, role names, uuidv7/timestamp conventions, smoke path, and CI contracts are authoritative.
