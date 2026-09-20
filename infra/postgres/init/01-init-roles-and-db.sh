#!/usr/bin/env bash
# ==============================================================================
# 01-init-roles-and-db.sh
#
# Idempotent initialization of ProcureFlow roles, database, and schema ownership.
# Executed automatically by PostgreSQL docker-entrypoint on initial cluster creation.
# ==============================================================================

set -euo pipefail

MIGRATOR_PASSWORD="${PROCUREFLOW_MIGRATOR_PASSWORD:-procureflow_migrator_pass}"
APP_PASSWORD="${PROCUREFLOW_APP_PASSWORD:-procureflow_app_pass}"

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<EOSQL
-- 1. Create owner role (NOLOGIN, owns database/schema)
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'procureflow_owner') THEN
    CREATE ROLE procureflow_owner NOLOGIN;
  END IF;
END
\$\$;

-- 2. Create migrator role (LOGIN, scoped DDL authority)
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'procureflow_migrator') THEN
    CREATE ROLE procureflow_migrator WITH LOGIN PASSWORD '${MIGRATOR_PASSWORD}';
  ELSE
    ALTER ROLE procureflow_migrator WITH PASSWORD '${MIGRATOR_PASSWORD}';
  END IF;
END
\$\$;
GRANT procureflow_owner TO procureflow_migrator;

-- 3. Create app runtime role (LOGIN, DML only, NO DDL)
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'procureflow_app') THEN
    CREATE ROLE procureflow_app WITH LOGIN PASSWORD '${APP_PASSWORD}'
      NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  ELSE
    ALTER ROLE procureflow_app WITH PASSWORD '${APP_PASSWORD}'
      NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;
END
\$\$;

-- 4. Secure schema ownership and default privileges in application database
ALTER DATABASE procureflow OWNER TO procureflow_owner;
ALTER SCHEMA public OWNER TO procureflow_owner;

-- Revoke default public creation privileges
REVOKE ALL ON SCHEMA public FROM PUBLIC;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;

-- Grant schema access
GRANT USAGE, CREATE ON SCHEMA public TO procureflow_owner;
GRANT USAGE, CREATE ON SCHEMA public TO procureflow_migrator;
GRANT USAGE ON SCHEMA public TO procureflow_app;

-- Default DML privileges for objects created by owner or migrator
ALTER DEFAULT PRIVILEGES FOR ROLE procureflow_owner IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO procureflow_app;
ALTER DEFAULT PRIVILEGES FOR ROLE procureflow_owner IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO procureflow_app;

ALTER DEFAULT PRIVILEGES FOR ROLE procureflow_migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO procureflow_app;
ALTER DEFAULT PRIVILEGES FOR ROLE procureflow_migrator IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO procureflow_app;
EOSQL

echo "[INIT] ProcureFlow roles, database, and schema ownership established successfully."
