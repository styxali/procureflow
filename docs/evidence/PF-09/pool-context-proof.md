# PF-09 Pool Context Leakage Proof

## Invariants Verified

1. **Transaction-Local Setting Guarantee:**
   - All session context variables in PF-09:
     - `app.current_auth_issuer`
     - `app.current_auth_subject`
     - `app.current_user_id`
     - `app.current_organization_id`
   - Are set strictly using:
     ```sql
     SELECT set_config('app.<setting>', <value>, true);
     ```
   - The third parameter `true` marks the setting as `is_local`, which instructs PostgreSQL to automatically revert the setting to its prior state upon transaction commit or rollback.

2. **Absence After Commit Drill:**
   - In `oidc-authentication.e2e-spec.ts` test 17:
     - An authenticated tenant transaction was executed.
     - Following transaction completion, the underlying client connection was queried directly.
     - `current_setting('app.current_auth_issuer', true)` returned NULL.
     - `current_setting('app.current_auth_subject', true)` returned NULL.
     - `current_setting('app.current_user_id', true)` returned NULL.
     - `current_setting('app.current_organization_id', true)` returned NULL.
   - Result: No context parameters leak across pooled connections or subsequent transactions.
