# PF-09 Issue

- Feature: OIDC Authentication, Users, Memberships, and Verified Tenant Resolution
- Focus: OpenID Connect token validation, internal User provisioning anchored to (authIssuer, authSubject), OrganizationMembership authorization, atomic organization creation with initial OWNER assignment, transaction-local tenant context resolution with membership-before-context enforcement.
- Scope: Provider-neutral OIDC authentication and verified tenancy boundary. Supplier HTTP APIs remain out of scope for PF-09.
- Decision Authority: Ali (@styxali)
