# PgBouncer Image Identity & Environment Evidence

Verified on 2026-09-19:

```text
Image Tag: pgbouncer/pgbouncer:1.25.2 (VERSION-PINNED)
Image Provenance: Community-maintained Docker Hub image (docker.io/pgbouncer/pgbouncer)
Resolved Manifest Digest: sha256:c0c55b277858ca308eb5df7baf8b83fbaea60b2c666604f29d8fe25e9decac68
Binary Path: /opt/pgbouncer/pgbouncer
Version: PgBouncer 1.25.2
Libraries: libevent 2.1.13-stable, adns: c-ares 1.34.8, tls: OpenSSL 3.5.8 25 Aug 2026
```

> **Image Provenance Note:** `pgbouncer/pgbouncer` is a community Docker Hub distribution maintained by the PgBouncer community repository, not an official Docker Library image (`library/*`) or core PostgreSQL Global Development Group distribution.

---

## Configuration Mandate

- `pool_mode = transaction` (server connection returned immediately after transaction commits)
- `max_prepared_statements = 100` (supports prepared statement caching in PgBouncer 1.25+)
- `auth_type = scram-sha-256` (SCRAM authentication matching PostgreSQL 18 password encryption)
- `admin_users = procureflow_app,postgres` (allows pool and statistics introspection)
