# Local OIDC Authentication Guide

This guide describes how to configure, run, and test OpenID Connect (OIDC) authentication locally for ProcureFlow development.

---

## 1. Overview

ProcureFlow uses standard OpenID Connect (OIDC) for API resource server authentication:
* The API validates JWT access tokens signed by an external identity provider using RSA RS256.
* Public keys are dynamically fetched and cached from the provider's JWKS endpoint.
* For local development, a pre-configured Keycloak 26.7.4 container provides a fully deterministic OIDC identity provider.
* The API remains completely provider-neutral: it does not import Keycloak SDKs and communicates exclusively via standard OIDC claims (`iss`, `sub`, `aud`, `exp`) and JWKS endpoints.

---

## 2. Infrastructure Setup

### Container Specification
* **Image:** `quay.io/keycloak/keycloak:26.7.4`
* **Port:** `8080` (HTTP)
* **Realm Import:** `infra/keycloak/realm-procureflow.json`

### Starting Keycloak
Keycloak is declared as a service in `docker-compose.yml`. Start it via:
```bash
docker compose up -d keycloak
```

Wait until Keycloak completes the realm import and becomes ready:
```bash
curl -s http://localhost:8080/health/ready
```

---

## 3. Realm Configuration and Test Identities

The realm import (`infra/keycloak/realm-procureflow.json`) configures:
* **Realm Name:** `procureflow`
* **Client ID:** `procureflow-api` (public client, no client secret required)
* **Audience:** `procureflow-api`

### Deterministic Development Users

| Username | Password | Email | Display Name |
| :--- | :--- | :--- | :--- |
| `alice` | `alice` | `alice@example.com` | `Alice Engineer` |
| `bob` | `bob` | `bob@example.com` | `Bob Buyer` |

---

## 4. Obtaining Access Tokens

You can request an access token using standard OAuth2 Direct Access Grants (Password Grant):

```bash
# Request token for Alice
ALICE_TOKEN=$(curl -s -X POST \
  http://localhost:8080/realms/procureflow/protocol/openid-connect/token \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "client_id=procureflow-api" \
  -d "grant_type=password" \
  -d "username=alice" \
  -d "password=alice" \
  -d "scope=openid profile email" | jq -r .access_token)

echo "Alice Token: ${ALICE_TOKEN:0:20}..."
```

---

## 5. API Configuration

When running the API locally, set the following environment variables (configured with standard development defaults):

```bash
export OIDC_ISSUER="http://localhost:8080/realms/procureflow"
export OIDC_AUDIENCE="procureflow-api"
export OIDC_JWKS_URL="http://localhost:8080/realms/procureflow/protocol/openid-connect/certs"
```

---

## 6. Testing Authenticated Endpoints

### 1. Unauthenticated Request (Expect HTTP 401)
```bash
curl -i -X POST http://localhost:3000/v1/organizations \
  -H "Content-Type: application/json" \
  -d '{"slug": "test-corp", "name": "Test Corp"}'
```
Response:
```http
HTTP/1.1 401 Unauthorized
{"statusCode":401,"message":"Unauthorized"}
```

### 2. Authenticated Request with Bearer Token (Expect HTTP 201)
```bash
curl -i -X POST http://localhost:3000/v1/organizations \
  -H "Authorization: Bearer ${ALICE_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{"slug": "acme-corp", "name": "Acme Corporation"}'
```
Response:
```http
HTTP/1.1 201 Created
{
  "id": "01923456-789a-7bc0-8def-0123456789ab",
  "slug": "acme-corp",
  "name": "Acme Corporation",
  "createdAt": "2026-09-20T18:00:00.000Z",
  "updatedAt": "2026-09-20T18:00:00.000Z"
}
```

Upon execution:
1. Alice's OIDC token is validated against Keycloak's JWKS.
2. An internal `User` record is provisioned for `(issuer, subject)`.
3. The `acme-corp` Organization record is inserted.
4. An `OrganizationMembership` assigning Alice the `OWNER` role is atomically created in PostgreSQL.
