# PF-11 Compiled API Smoke Test Proof

## Overview

The compiled production binary of ProcureFlow (`apps/api/dist/main.js`) was verified end-to-end using `scripts/api/smoke-compiled.mjs`.

## Smoke Test Verification Flow

1. **Ephemeral Infrastructure Setup:**
   - Disposable PostgreSQL 18.6 container started via Testcontainers.
   - Database roles initialized: `procureflow_owner`, `procureflow_migrator`, and restricted `procureflow_app`.
   - All migrations deployed via `prisma migrate deploy`, including migration `20260923000000_add_organization_invitations`.
   - Local Keycloak container started with `realm-procureflow.json` pre-seeded with synthetic users `alice` (OWNER) and `bob` (invited user), both with verified emails (`email_verified: true`).

2. **OIDC Authentication & Token Issuance:**
   - Verified Keycloak OIDC discovery (`/.well-known/openid-configuration`) and JWKS endpoint.
   - Obtained signed Keycloak OIDC access tokens for Alice and Bob.

3. **Compiled Application Lifecycle:**
   - Spawned `node apps/api/dist/main.js` on ephemeral port.
   - Verified `GET /health/live` returns HTTP 200 (`status: "ok"`).
   - Verified `GET /health/ready` returns HTTP 200 with database health status up.
   - Verified active connection to PostgreSQL uses restricted role `procureflow_app` (NOSUPERUSER, NOBYPASSRLS).

4. **Security & Unauthenticated Boundary:**
   - `POST /v1/organizations` without Bearer token returns HTTP 401 Unauthorized.
   - `POST /v1/organizations/:id/suppliers` without Bearer token returns HTTP 401 Unauthorized.
   - `POST /v1/organizations/:id/invitations` without Bearer token returns HTTP 401 Unauthorized.

5. **Organization Creation & Invitation Flow:**
   - Alice creates organization -> HTTP 201 (`id: <uuid>`). Alice is OWNER.
   - Alice creates invitation for `bob@example.com` -> HTTP 201 with Base64URL secret token.
   - Plaintext token extracted only in memory.
   - Bob accepts invitation with token -> HTTP 201 (`role: "MEMBER"`). Bob is now MEMBER.

6. **Authorization Matrix Verification:**
   - Alice (OWNER) creates supplier -> HTTP 201 Created.
   - Bob (MEMBER) lists suppliers -> HTTP 200 OK.
   - Bob (MEMBER) attempts to create supplier -> HTTP 403 Forbidden (`"Insufficient organization permission."`).
   - Bob (MEMBER) attempts to create invitation -> HTTP 403 Forbidden (`"Insufficient organization permission."`).

7. **Clean Shutdown & Resilience Drills:**
   - SIGTERM signal sent to compiled process -> clean graceful exit.
   - Database unavailable smoke drill verifies failed startup when database is unreachable.
   - All ephemeral test containers stopped and removed.
