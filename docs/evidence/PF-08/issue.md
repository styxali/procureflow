# PF-08 Issue

- Feature: Enforce Tenant Isolation with PostgreSQL Row-Level Security
- Focus: Tenant isolation, PostgreSQL RLS, Supplier entity, transaction-local tenant context, connection-pool leakage prevention
- Scope: Database-layer tenant isolation only (no unauthenticated supplier HTTP routes, no OIDC/memberships yet)
- Authority: Ali (@styxali)
