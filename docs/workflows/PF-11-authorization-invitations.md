# PF-11 — Organization Authorization and Membership Invitations

## Outcome
OIDC identity -> internal User -> membership -> permission -> tenant transaction -> RLS -> business operation.

## Permission matrix
| Permission | OWNER | MEMBER |
|---|---:|---:|
| supplier:read | yes | yes |
| supplier:create | yes | no |
| membership:invite | yes | no |

## Invitation lifecycle
OWNER creates invite -> 256-bit opaque token returned once -> SHA-256 hash stored -> invitee authenticates -> verified email matches -> MEMBER membership created -> token consumed.

## Security invariants
- OIDC/Keycloak roles never grant ProcureFlow organization permissions.
- Permission check and business operation share the same verified tenant transaction.
- Plaintext invitation token is never persisted or logged.
- Invitation acceptance requires verified matching email.
- OWNER invitation role cannot be requested through this flow.
- Invalid invitation states are enumeration-resistant.
- Concurrent acceptance is serialized and single-use.

## Verification policy
Focused tests while implementing. One final pnpm check. No routine act unless CI workflow files themselves change.

## Excluded
- invitation delivery/list/revoke endpoint
- role changes/member removal/ownership transfer
- custom permissions
- audit/idempotency/outbox/events
