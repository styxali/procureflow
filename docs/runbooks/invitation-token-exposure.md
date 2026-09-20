# Runbook: Invitation Token Exposure Incident Response

**Severity:** High
**Classification:** Security Incident / Credential Exposure
**Applicable Services:** ProcureFlow API, PostgreSQL Database

---

## 1. Overview and Immediate Containment

An invitation secret token is a 256-bit high-entropy credential returned once upon invitation creation. If a plaintext invitation token appears in application logs, client crash dumps, communications channels, or public issue trackers, treat the invitation as **immediately compromised**.

### Immediate Rules
1. **DO NOT COPY OR RE-LOG THE SECRET:** Never paste, forward, or commit the plaintext token into Slack, email, issue trackers, or documentation.
2. **DO NOT DISABLE ROW LEVEL SECURITY:** Never disable RLS, alter security definer functions, or run ad-hoc destructive SQL (`DELETE FROM organization_invitations`) to clean up records.
3. **DO NOT USE ADMINISTRATIVE DELETION:** Invitations form an auditable security trail; revoke the record by timestamp rather than destroying the row.

---

## 2. Step-by-Step Remediation Procedure

### Step 1: Compute the SHA-256 Digest of the Exposed Secret
Compute the SHA-256 digest locally in an ephemeral terminal to locate the affected database row:
```bash
# Compute lowercase hex SHA-256 digest (macOS / Linux)
echo -n "<EXPOSED_PLAINTEXT_TOKEN>" | sha256sum | awk '{print $1}'
```
Record the resulting 64-character hex hash. The hash is safe to store in incident tracking tickets.

### Step 2: Query Invitation Status and Associated Organization
Connect to PostgreSQL via the direct administrative or migrator connection:
```sql
SELECT
    id,
    organization_id,
    invited_email,
    role,
    expires_at,
    accepted_at,
    accepted_by_user_id,
    revoked_at,
    created_at
FROM organization_invitations
WHERE token_hash = '<COMPUTED_64_CHAR_HEX_HASH>';
```

Evaluate the current state:
- **Case A: Unaccepted (`accepted_at IS NULL` and `revoked_at IS NULL`):** The token has not yet been used. Proceed immediately to Step 3 (Revocation).
- **Case B: Already Accepted (`accepted_at IS NOT NULL`):** The token was claimed prior to exposure or by the attacker. Proceed immediately to Step 4 (Membership Inspection).
- **Case C: Already Revoked or Expired:** No further exposure is possible; confirm state and proceed to Step 5.

### Step 3: Revoke Compromised Invitation Safely
Execute an atomic update to mark the invitation revoked:
```sql
UPDATE organization_invitations
SET revoked_at = CURRENT_TIMESTAMP
WHERE token_hash = '<COMPUTED_64_CHAR_HEX_HASH>'
  AND revoked_at IS NULL;
```
Verify the update affected exactly 1 row. Once `revoked_at` is set, any attempt to accept the token returns HTTP 404 "Organization invitation not found."

### Step 4: Inspect and Address Compromised Membership (If Accepted)
If `accepted_at` is NOT NULL:
1. Identify the accepting user:
```sql
SELECT u.id, u.auth_issuer, u.auth_subject, u.email, m.role, m.created_at
FROM organization_memberships m
JOIN users u ON u.id = m.user_id
WHERE m.organization_id = '<ORGANIZATION_ID>'
  AND m.user_id = '<ACCEPTED_BY_USER_ID>';
```
2. Verify whether `u.email` corresponds to the legitimate intended invitee or an unauthorized actor.
3. If claimed by an unauthorized account:
   - Revoke or remove the unauthorized membership record.
   - Audit all operations performed by `u.id` in `<ORGANIZATION_ID>` (check `suppliers` creation and queries).
   - Invalidate any active sessions for the compromised subject in the OIDC identity provider.

### Step 5: Issue Replacement Invitation
Once the compromised invitation is revoked, the organization owner may create a fresh invitation:
- The partial unique index (`organization_invitations_active_email_key`) ignores rows where `revoked_at IS NOT NULL`.
- The owner can immediately issue a new invitation via `POST /v1/organizations/:id/invitations`.
- Transmit the new plaintext token securely to the intended recipient.

---

## 3. Verification & Proof of Containment

Prove that the compromised token is permanently unusable:
1. Execute an acceptance attempt using the exposed token:
```bash
curl -X POST "http://localhost:3000/v1/organization-invitations/accept" \
  -H "Authorization: Bearer <VALID_JWT>" \
  -H "Content-Type: application/json" \
  -d '{"token":"<EXPOSED_PLAINTEXT_TOKEN>"}'
```
2. Expected response: HTTP 404 Not Found:
```json
{
  "statusCode": 404,
  "error": "Not Found",
  "message": "Organization invitation not found."
}
```
3. Confirm that no membership record was created in PostgreSQL.
