# PF-10 Authorization Proof

## Verification Strategy
We verify tenant authorization and anti-enumeration across distinct roles (`OWNER`, `MEMBER`) and cross-tenant boundaries.

## Proven Invariants

### 1. Dual Role Access (OWNER and MEMBER)
In PF-10, fine-grained RBAC is deferred: both `OWNER` and `MEMBER` are permitted to create and list suppliers within their organization.
- **Alice** (`OWNER` of Org A):
  - `POST /v1/organizations/:orgAId/suppliers` -> HTTP 201 Created.
  - `GET /v1/organizations/:orgAId/suppliers` -> HTTP 200 OK.
- **Charlie** (`MEMBER` of Org A):
  - `POST /v1/organizations/:orgAId/suppliers` -> HTTP 201 Created.
  - `GET /v1/organizations/:orgAId/suppliers` -> HTTP 200 OK.

### 2. Cross-Tenant Isolation
- **Alice** attempting to access **Bob's** Org B:
  - `POST /v1/organizations/:orgBId/suppliers` -> HTTP 404 Not Found.
  - `GET /v1/organizations/:orgBId/suppliers` -> HTTP 404 Not Found.
- **Bob** attempting to access **Alice's** Org A:
  - `POST /v1/organizations/:orgAId/suppliers` -> HTTP 404 Not Found.
  - `GET /v1/organizations/:orgAId/suppliers` -> HTTP 404 Not Found.

### 3. Resistance to Tenant Enumeration Oracles
- Non-existent Organization UUID:
  - `POST /v1/organizations/01924512-4217-7359-9686-fb7c99fb1f2c/suppliers` -> HTTP 404
  - `GET /v1/organizations/01924512-4217-7359-9686-fb7c99fb1f2c/suppliers` -> HTTP 404
- Real but unassociated Organization UUID:
  - `POST /v1/organizations/:otherOrgId/suppliers` -> HTTP 404
  - `GET /v1/organizations/:otherOrgId/suppliers` -> HTTP 404
- Identical response payload:
```json
{
  "statusCode": 404,
  "error": "Not Found",
  "message": "Organization not found."
}
```
No database existence query is made prior to membership verification. Callers cannot determine whether an organization exists by probing status codes or error messages.
