# PgBouncer Authentication File Security Proof

Verified on 2026-09-20:

## 1. Zero Usable Secrets in Version Control
- The committed configuration file is `infra/pgbouncer/userlist.txt.template`.
- It contains only non-secret, non-usable placeholder tokens:
  ```text
  "procureflow_app" "${PROCUREFLOW_APP_PASSWORD}"
  "postgres" "${POSTGRES_PASSWORD}"
  ```
- No plaintext passwords, MD5 hashes, or SCRAM verifiers are committed to the repository.

## 2. Ignored Runtime File Generation
- The actual runtime auth file `infra/pgbouncer/userlist.txt` is created dynamically by `scripts/database/generate-pgbouncer-auth.mjs`.
- The generation script sets POSIX file mode `0600` (read/write by owner only).
- The file is explicitly ignored in `.gitignore`:
  ```gitignore
  # Local PgBouncer runtime secrets (generated from template)
  infra/pgbouncer/userlist.txt
  !infra/pgbouncer/userlist.txt.template
  ```
- Lifecycle commands (`pnpm db:up` and `pnpm db:auth:generate`) execute generation automatically before starting Docker services.

## 3. Automated Governance Validation
The repository verification suite (`scripts/repository/verify.sh`) asserts that:
1. `infra/pgbouncer/userlist.txt.template` exists.
2. `infra/pgbouncer/userlist.txt.template` contains placeholders (`${PROCUREFLOW_APP_PASSWORD}`).
3. `infra/pgbouncer/userlist.txt` is listed in `.gitignore`.
4. `scripts/database/generate-pgbouncer-auth.mjs` exists and is marked executable (`+x`).
