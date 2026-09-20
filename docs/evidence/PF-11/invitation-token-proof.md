# PF-11 Invitation Token Cryptographic & Isolation Proof

## Token Properties & Invariants

1. **Entropy:**
   - Generated via Node.js native `crypto.randomBytes(32)` providing 256 bits of cryptographically secure random material.
   - Encoded as unpadded Base64URL yielding exactly 43 characters (`^[A-Za-z0-9_-]{43}$`).

2. **Digest Computation:**
   - SHA-256 digest computed via `crypto.createHash('sha256').update(token, 'utf8').digest('hex')`.
   - Generates exactly 64 lowercase hex characters (`^[a-f0-9]{64}$`).

3. **Storage & Exposure Isolation:**
   - **Database Storage:** The PostgreSQL table `organization_invitations` has column `token_hash CHAR(64) NOT NULL UNIQUE`. There is NO plaintext token column in the schema.
   - **Persistence Invariant:** Verified in `apps/api/test/organization-invitations.e2e-spec.ts` (test 2):
     ```typescript
     const expectedHash = crypto.createHash("sha256").update(bobTokenSecret, "utf8").digest("hex");
     expect(dbRow?.tokenHash).toBe(expectedHash);
     expect(expectedHash).not.toBe(bobTokenSecret);
     expect((dbRow as Record<string, unknown>).token).toBeUndefined();
     ```
   - **Response Contract:** Plaintext token returned exactly once in the HTTP 201 response payload of `POST /v1/organizations/:id/invitations`.
   - **Logging & Evidence Protection:** No logger or telemetry prints the invitation token or request body. Neither tests, documentation, nor evidence files persist real plaintext secrets.
