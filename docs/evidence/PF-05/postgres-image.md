# PostgreSQL Image Identity & Environment Evidence

Verified on 2026-09-19:

```text
Image Tag: postgres:18.6-bookworm (VERSION-PINNED)
Image Provenance: Official Docker Hub Library image (docker.io/library/postgres)
Resolved Manifest Digest: sha256:3725f4e2499eef5134592b3b4ab79a543ed7f8e533b05b5b637af926630f6650
Server Version: postgres (PostgreSQL) 18.6 (Debian 18.6-1.pgdg12+2)
PG_MAJOR: 18
PG_VERSION: 18.6-1.pgdg12+2
PGDATA: /var/lib/postgresql/18/docker
```

---

## PG18 Storage Layout Rule

PostgreSQL 18 stores cluster data under `/var/lib/postgresql/18/docker`.
The named persistent volume in Docker Compose must mount at:

```yaml
volumes:
  - pgdata:/var/lib/postgresql
```

Mounting only `/var/lib/postgresql/data` (legacy PG17 layout) fails to persist the PG18 cluster directory and is rejected by repository governance.

---

## Native UUIDv7 Verification

Executed inside `postgres:18.6-bookworm`:

```sql
SELECT uuidv7();
```

Output:
```text
                uuidv7
--------------------------------------
 01a0bb78-8620-7ca5-97bf-4a993d3de48b
(1 row)
```

Confirmed: PostgreSQL 18 natively generates time-ordered UUIDv7 identifiers.
