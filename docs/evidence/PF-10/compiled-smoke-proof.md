# PF-10 Compiled Application Smoke Proof with Real Keycloak

## Test Environment
- Script: `scripts/api/smoke-compiled.mjs`
- Pinned Keycloak Container: `quay.io/keycloak/keycloak:26.7.4`
- Pinned Realm: `./infra/keycloak/realm-procureflow.json`
- Application: Production build compiled via `pnpm --filter @procureflow/api build`
- Database: Disposable PostgreSQL 18 with migrations applied

## Execution Sequence and Results
1. **Keycloak Startup & Discovery**:
   - Container initialized in ~8 seconds.
   - OIDC discovery available at `http://localhost:8080/realms/procureflow/.well-known/openid-configuration`.
   - JWKS available at `http://localhost:8080/realms/procureflow/protocol/openid-connect/certs`.
2. **Direct Grant Authentication**:
   - Obtained real JWT for user `alice` (`password: alice123!`) from client `procureflow-api`.
3. **Health Endpoints (Zero Auth Required)**:
   - `GET /health/live` -> HTTP 200 `{"status":"ok"}`.
   - `GET /health/ready` -> HTTP 200 `{"status":"ok","info":{"database":{"status":"up"}}}`.
4. **Supplier Unauthenticated Rejection**:
   - `POST /v1/organizations/01924512-4217-7359-9686-fb7c99fb1f2c/suppliers` without token -> HTTP 401.
5. **Authenticated End-to-End Flow**:
   - `POST /v1/organizations` with Alice token -> HTTP 201 Created Organization.
   - `POST /v1/organizations/:orgId/suppliers` with `code: smoke-supplier` -> HTTP 201 Created Supplier.
   - `GET /v1/organizations/:orgId/suppliers` with Alice token -> HTTP 200 OK (returned created supplier in `items`).
   - Duplicate `POST /v1/organizations/:orgId/suppliers` with `code: smoke-supplier` -> HTTP 409 Conflict.
6. **Runtime Role Verification**:
   - Verified PostgreSQL connection active user is restricted `procureflow_app`.
7. **Failure Drills**:
   - Graceful SIGTERM shutdown completed cleanly.
   - Unavailable DB readiness drill responded with 503 Service Unavailable.
   - Missing DB bootstrap drill failed fast on startup as expected.
