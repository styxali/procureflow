# ProcureFlow

ProcureFlow is a staff-level backend engineering portfolio project developed incrementally in public repository history.

Its business domain—B2B procurement and supplier operations—is intentionally bounded so the repository can focus deeply on production engineering disciplines: strict database invariants, tenant isolation, reliable messaging, distributed observability, failure resilience, bounded AI integration, and cloud delivery.

The repository does not claim capabilities before their corresponding pull requests, tests, and evidence exist.

---

## Repository Status

* **Current Stage**: Repository Governance & Bootstrap (PF-01)
* **Implemented Capabilities**: Monorepo scaffolding, runtime pinning, and repository governance protocols.
* **Application Status**: No application code, database schemas, messaging infrastructure, or CI workflows have been implemented yet. Capabilities arrive incrementally through issue-linked, reviewed pull requests.

---

## Planned Architecture

```text
apps/
├── api/          NestJS synchronous HTTP entry point
├── events/       RabbitMQ domain-event consumers and publishers
├── worker/       Asynchronous background and operational jobs
└── web/          Next.js thin workbench interface

packages/
├── contracts/    Commands, events, and API schema contracts
├── database/     Prisma, SQL migrations, RLS policies, and database utilities
├── observability/ OpenTelemetry instrumentation, metrics, and context propagation
├── testing/      Fixtures, builders, test containers, and test utilities
└── config/       Shared TypeScript and tooling configurations
```

The directories above define the intended system boundary. Applications and packages will be introduced individually with accompanying architecture decision records and automated tests.

---

## Key Strategic Decisions

* **Database Authority**: PostgreSQL will serve as the authoritative business store, enforcing durable constraints, idempotency state, and audit logs.
* **Tenant Isolation**: PostgreSQL Row-Level Security (RLS) is planned as defense-in-depth isolation behind server-side authorization gates, not as the application authorization system.
* **Messaging Transport**: RabbitMQ is the planned asynchronous broker using transactional outbox publication, publisher confirms, and idempotent inbox consumers.
* **Ephemeral Acceleration**: Redis is planned exclusively for non-authoritative concerns (e.g. rate limiting, transient caching).
* **AI Integration**: AI is a first-class engineering track with provider-neutral ports, deterministic test models, structured output validation, evals, and strict human authority for business state mutations.
* **CI Strategy**: GitHub-hosted Actions will serve as the default remote CI authority. Self-hosted Azure runners remain an optional future consideration only if an actual heavy workload proves GitHub-hosted runners insufficient.

---

## Governance and Workflow

ProcureFlow is developed using an asymmetric human-AI engineering protocol:

* **[ProcureFlow Engineering Game](docs/workflows/00-procureflow-engineering-game.md)** — Core delivery protocol, authority boundaries, and engineering standards.
* **[Contributing Guide](CONTRIBUTING.md)** — Branch naming, commit conventions, and review workflow.
* **[GitHub Workflow Guide](docs/guides/github-workflow.md)** — Step-by-step developer lifecycle and Git/GitHub procedures.
* **[ADR-0001: Trunk-Based Development](docs/adr/0001-adopt-trunk-based-development.md)** — Architecture decision adopting trunk-based integration and squash merges.

---

## Runtime Requirements

* **Node.js**: `>=24.18.0 <25` (pinned in `.nvmrc`)
* **Package Manager**: `pnpm@11.15.1` (pinned via `packageManager` in `package.json`)
