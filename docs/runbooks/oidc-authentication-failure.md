# Runbook: OIDC Authentication and Tenant Resolution Failure

## Overview
This runbook guides on-call engineers in diagnosing and resolving authentication, token validation, and tenant membership failures in ProcureFlow.

---

## 1. Fast Triage Matrix

| Symptom / Status Code | Likely Root Cause | Immediate Action |
| :--- | :--- | :--- |
| **HTTP 401 Unauthorized** | Missing, malformed, expired, or invalid JWT signature | Verify `Authorization` header, inspect token claims with `jwt.io`, check IdP clock skew. |
| **HTTP 401 Unauthorized** | Issuer (`iss`) or Audience (`aud`) mismatch | Compare token `iss`/`aud` against API configuration (`OIDC_ISSUER`, `OIDC_AUDIENCE`). |
| **HTTP 401 Unauthorized** | JWKS endpoint unreachable or key rotation failure | Verify API egress connectivity to `OIDC_JWKS_URL` and ensure IdP publishes active signing keys. |
| **Membership Denied** | User exists but lacks `OrganizationMembership` | Inspect `organization_memberships` table for `(organization_id, user_id)`. |
| **Database RLS Error** | Context setting missing or session variable cleared | Ensure operation executes inside `runInAuthenticatedTransaction` or `runInAuthorizedTenantTransaction`. |

---

## 2. Failure Scenarios and Remediation

### Scenario A: Token Signature Verification Fails (JWKS Issue)

**Symptoms:**
* Clients receive `HTTP 401 Unauthorized`.
* Server logs show JWKS retrieval timeout or `kid` not found in JWKS.

**Diagnosis:**
1. Check JWKS endpoint reachability from the API container or host:
   ```bash
   curl -i "${OIDC_JWKS_URL}"
   ```
2. Verify that the `kid` in the access token's JWT header exists in the keys array returned by the JWKS endpoint:
   ```bash
   # Decode header
   echo "${TOKEN}" | cut -d. -f1 | base64 -d | jq .
   ```
3. Ensure no egress firewall or proxy is blocking outbound HTTPS requests to the OIDC provider.

**Remediation:**
* If keys were rotated on the IdP, verify the JWKS cache TTL or restart the API process to refresh cached keys.
* For local development, ensure Keycloak is running and healthy at `http://localhost:8080`.

---

### Scenario B: Issuer or Audience Mismatch

**Symptoms:**
* Validly signed token rejected with `HTTP 401 Unauthorized`.

**Diagnosis:**
1. Inspect decoded token payload:
   ```bash
   echo "${TOKEN}" | cut -d. -f2 | base64 -d | jq .
   ```
2. Check configured API environment variables:
   * `OIDC_ISSUER`: Must match token `iss` claim exactly (including trailing slashes or realm path).
   * `OIDC_AUDIENCE`: Must match token `aud` claim (or be present in `aud` array).

**Remediation:**
* Align the environment configuration with the IdP realm settings.
* In Keycloak, ensure client audience mapper or `aud` is correctly configured for client `procureflow-api`.

---

### Scenario C: Expired Access Token

**Symptoms:**
* Token worked previously but now returns `HTTP 401 Unauthorized`.

**Diagnosis:**
1. Inspect `exp` claim:
   ```bash
   EXP=$(echo "${TOKEN}" | cut -d. -f2 | base64 -d | jq .exp)
   NOW=$(date +%s)
   echo "Exp: ${EXP}, Now: ${NOW}, Diff: $((EXP - NOW))s"
   ```
2. If `Diff` is negative, the token has expired.

**Remediation:**
* Client must refresh the token via OIDC refresh token grant or re-authenticate.

---

### Scenario D: Tenant Membership Denial (`OrganizationMembershipRequiredError`)

**Symptoms:**
* Authenticated caller receives membership authorization error when accessing organization resources.

**Diagnosis:**
1. Identify internal User corresponding to token:
   ```sql
   SELECT id, auth_issuer, auth_subject, email
   FROM users
   WHERE auth_issuer = '<iss>' AND auth_subject = '<sub>';
   ```
2. Check if a membership record exists for this user and the requested organization:
   ```sql
   SELECT id, organization_id, user_id, role
   FROM organization_memberships
   WHERE organization_id = '<target_org_id>' AND user_id = '<user_id>';
   ```

**Remediation:**
* If the user is not a member, access is legitimately denied (membership-before-context invariant).
* If the user should be a member, an organization `OWNER` must grant access via membership administration.

---

### Scenario E: Database RLS Isolation Errors

**Symptoms:**
* Query returns 0 rows or throws query violation when operating on `users` or `organization_memberships`.

**Diagnosis:**
1. Check if the database query was executed directly on `client.prisma` instead of inside `runInAuthenticatedTransaction` or `runInAuthorizedTenantTransaction`.
2. Inspect runtime role privileges:
   ```sql
   SELECT rolname, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = 'procureflow_app';
   ```
   Must be `rolsuper = false` and `rolbypassrls = false`.

**Remediation:**
* Always execute tenant-scoped queries within `TenantAccessService.run(...)` or `runInAuthorizedTenantTransaction(...)`.
* Ensure `set_config` is invoked with `is_local = true` inside the transaction.
