# PF-05 Version Research & Compatibility Matrix

Execution-time registry verification conducted on 2026-09-19:

| Component | Target Baseline | Registry Verified | Status / Notes |
|---|---|---|---|
| **PostgreSQL** | `18.6` | `18.6 (Debian 18.6-1.pgdg12+2)` | Available via `postgres:18.6-bookworm` |
| **PostgreSQL Docker Image** | `postgres:18.6-bookworm` | `sha256:3725f4e2499eef5134592b3b4ab79a543ed7f8e533b05b5b637af926630f6650` | Verified on Docker Hub; PGDATA `/var/lib/postgresql/18/docker` |
| **PgBouncer** | `1.25.2` | `1.25.2` | Verified via `pgbouncer/pgbouncer:1.25.2` |
| **PgBouncer Docker Image** | `pgbouncer/pgbouncer:1.25.2` | `sha256:c0c55b277858ca308eb5df7baf8b83fbaea60b2c666604f29d8fe25e9decac68` | Verified; OpenSSL 3.5.8, libevent 2.1.13 |
| **Prisma CLI** | `7.10.0` | `7.10.0` | Verified on npm; Prisma 8 RC deferred |
| **@prisma/client** | `7.10.0` | `7.10.0` | Verified on npm |
| **@prisma/adapter-pg** | `7.10.0` | `7.10.0` | Verified on npm |
| **pg** | `8.23.0` | `8.23.0` | Verified on npm |
| **@types/pg** | `8.23.1` | `8.23.1` | Verified on npm |
| **@testcontainers/postgresql** | `12.1.0` | `12.1.0` | Verified on npm |
| **Node.js** | `24.18.0` | `v24.18.0` | Pinned repository contract (.nvmrc) |
| **pnpm** | `11.15.1` | `11.15.1` | Pinned packageManager contract |

---

## Architectural Compatibility Conclusions

1. **PostgreSQL 18 UUIDv7:** Verified that `SELECT uuidv7();` executes natively in PostgreSQL 18.6 without extension dependencies.
2. **PostgreSQL 18 Storage Layout:** Verified `PGDATA=/var/lib/postgresql/18/docker`. Named volume mount target must be `/var/lib/postgresql`.
3. **Prisma 7 Configuration:** Uses `prisma.config.ts` with `defineConfig` and `datasource.url` referencing `DIRECT_DATABASE_URL` for migrations.
4. **Prisma Driver Adapter:** Uses `@prisma/adapter-pg` over `pg.Pool` targeting `DATABASE_URL` (PgBouncer transaction pooling on port 64320).
5. **No Prerelease Leaks:** Prisma 8.0.0-rc.15 is explicitly deferred per PF-05 policy; stable `7.10.0` is adopted.
