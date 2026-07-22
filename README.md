# ProcureFlow
ProcureFlow is a production-grade, event-driven B2B procurement platform built
as a staff-level engineering training project.
The project is developed incrementally through:
- test-driven development;
- GitHub issues and pull requests;
- architecture decision records;
- request-for-comments documents;
- production-style database migrations;
- observable asynchronous workflows;
- controlled failures, incidents, and recovery exercises.
## Planned Architecture

```text
apps/
├── api/ NestJS HTTP application
├── events/ RabbitMQ domain-event consumers and publishers
├── worker/ BullMQ operational workers
└── web/ Next.js application
packages/
├── contracts/ Commands, events, and API contracts
├── database/ Prisma, SQL, migrations, and database utilities
├── observability/ Logs, metrics, traces, and context propagation
├── testing/ Fixtures, builders, containers, and test utilities
└── config/ Shared TypeScript and tooling configuration

```
The directories above describe the intended architecture. Applications and packages will be introduced
individually through reviewed changes.

## Runtime

Node.js: 24.18.0

Package manager: pnpm 11

## Repository Status
Bootstrap phase.
No application code has been implemented.