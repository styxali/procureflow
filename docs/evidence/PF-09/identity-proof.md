# PF-09 Identity Stability and Provisioning Proof

## Invariants Verified

1. **Deterministic User Provisioning:**
   - When Alice (`sub: auth0|alice-12345`, `iss: https://auth.procureflow.local/realms/procureflow`) authenticates and creates Organization A, an internal `User` record is provisioned with UUIDv7 ID.
   - Alice User row count in PostgreSQL is exactly 1.

2. **Re-Authentication Identity Re-Use:**
   - When Alice presents a subsequent valid token and creates Organization A2, the system reuses the existing `User` record.
   - Total Alice User row count remains exactly 1.

3. **Profile Mutability vs Identity Immutability:**
   - Alice presents an updated token where `email` is changed from `alice@example.com` to `alice.new@example.com` and `name` is changed from `Alice Engineer` to `Alice Updated Senior Engineer`.
   - The internal `User` record updates `email` and `display_name`.
   - The internal `User.id` primary key remains identical.
   - Alice's existing organization memberships remain valid and attached to the same `User.id`.

4. **Multiple Distinct Identities:**
   - Bob (`sub: auth0|bob-67890`) authenticates and creates Organization B.
   - Bob's internal `User` record is created independently with a unique `User.id`.
   - Total distinct User rows in database: 2.
