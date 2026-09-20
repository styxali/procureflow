# PF-09 OIDC Token Validation Proof

## Verification Strategy
We created an end-to-end integration test suite in `apps/api/test/oidc-authentication.e2e-spec.ts` using:
* Real ephemeral RSA-2048 key pairs
* Real HTTP JWKS endpoint
* Real Passport-JWT strategy and `JwtAuthGuard`
* Real PostgreSQL 18 testcontainer running committed migrations

## Proof Results

| Test Case | Scenario | Expected | Actual | Result |
| :--- | :--- | :--- | :--- | :--- |
| **1** | Missing Authorization header | 401 Unauthorized | 401 | **PASS** |
| **2** | Wrong issuer (`iss`) claim | 401 Unauthorized | 401 | **PASS** |
| **3** | Wrong audience (`aud`) claim | 401 Unauthorized | 401 | **PASS** |
| **4** | Expired access token (`exp` < now) | 401 Unauthorized | 401 | **PASS** |
| **5** | Corrupted signature | 401 Unauthorized | 401 | **PASS** |
| **6** | Non-RS256 algorithm (e.g. HS256) | 401 Unauthorized | 401 | **PASS** |

### Redaction and Leakage Prevention
All 401 responses return sanitized payload:
```json
{
  "statusCode": 401,
  "message": "Unauthorized"
}
```
No JWKS endpoints, signing keys, stack traces, or internal error messages are leaked to clients.
