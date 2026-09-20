# ProcureFlow Engineering Game

## Senior Backend Delivery Protocol

**Status:** Revised governing workflow before PF-01 implementation
**Revision date:** 2026-09-19
**Purpose:** Build ProcureFlow as a public, recruiter-visible proof of production backend and AI engineering skill while preserving the broader ProcureMesh product blueprint outside the public repository.
**Canonical format:** Markdown in Git. PDF exports are optional derivatives, never the source of truth.
**Current strategic decisions:** no local `act`; GitHub-hosted Actions are the default remote CI authority; an Azure self-hosted runner is deferred as an optional future choice only if an actual heavy workload proves GitHub-hosted runners insufficient; PostgreSQL RLS is retained as defense-in-depth tenant isolation; PF-07 is the end of Foundation Release 0, not the end of ProcureFlow; AI is a first-class engineering track.

---

# 1. North Star

ProcureFlow is intentionally small in business scope and intentionally deep in engineering scope.

The repository must make it easy for a recruiter, engineering manager, CTO, client, or future collaborator to verify that the maintainer can:

- design explicit authority boundaries;
- model invariants rather than rely on happy-path application code;
- build secure multi-tenant systems;
- reason about database transactions and concurrency;
- design reliable asynchronous workflows;
- handle duplicates, retries, crashes, ambiguous states, and dependency failure;
- instrument and operate a system with production-style telemetry;
- define and measure SLOs and capacity;
- integrate AI without giving a model hidden authority;
- evolve schemas safely;
- package, secure, deploy, verify, and recover software;
- use Git and GitHub as an engineering record rather than as file storage;
- use disciplined engineering workflows with explicit verification rather than unchecked assumptions.

The governing principle is:

> Small domain. Large engineering signal. Every important claim must have inspectable evidence.

ProcureFlow is not optimized for feature count.

---

# 2. Product Boundary

The business surface remains deliberately narrow.

```text
Organization / Tenant
    -> users and memberships
    -> invitations and authorization
    -> suppliers
    -> supplier commands
    -> durable supplier events
    -> supplier-directory projection
    -> bounded AI-enabled supplier workflow
```

The domain exists to exercise serious engineering boundaries. It is not intended to become a full procurement suite.

## Explicit non-goals

Do not expand ProcureFlow merely to look larger.

Out of scope unless a future issue proves a specific engineering need:

- Amazon Business APIs;
- catalog, cart, ordering, package tracking, or Amazon reconciliation;
- a full requisition / purchase-order / invoice suite;
- payment processing;
- ERP replacement;
- microservices for their own sake;
- multiple databases for resume decoration;
- Kubernetes before the deployment problem justifies it;
- a generic workflow engine;
- a generic event-sourcing framework;
- an autonomous AI agent with business mutation authority;
- a broad RAG/chat product;
- speculative integrations that do not add a new engineering proof.

A future extension is justified only when it answers:

> What new engineering competency does this prove?

---

# 3. Technical Direction

The intended technical surface is broad enough to demonstrate modern production engineering while preserving clear ownership boundaries.

## Core application

- TypeScript
- NestJS
- pnpm workspace / monorepo
- pragmatic Clean / Hexagonal Architecture
- modular monolith first
- Next.js as a thin workbench later in the roadmap

## Data

- PostgreSQL as the authoritative business store
- Prisma for schema/client ergonomics
- reviewed SQL migrations when PostgreSQL-specific behavior matters
- PostgreSQL constraints for authoritative invariants
- Row-Level Security for tenant isolation
- optimistic concurrency where ordinary aggregate edits require stale-write protection
- explicit locking / retry discipline where scarce or concurrent authority requires it

## Asynchronous work

- RabbitMQ as the v1 message broker
- transactional outbox
- publisher confirms
- explicit at-least-once delivery semantics
- transactional inbox
- manual acknowledgement
- bounded retry
- dead-letter handling
- duplicate and crash recovery tests

## Ephemeral infrastructure

Redis is allowed for concerns that are explicitly non-authoritative, such as:

- bounded cache;
- distributed rate limiting;
- provider / AI quota coordination;
- short-lived coordination where loss is recoverable.

Redis must never become the authority for:

- tenant membership;
- supplier state;
- authorization state;
- durable events;
- idempotency truth where loss could duplicate a business mutation;
- audit history.

## Identity and authorization

- OIDC
- Keycloak locally
- internal user identity derived from verified issuer + subject
- tenant membership revalidated server-side
- RBAC / policy decisions inside ProcureFlow rather than blindly trusting identity-provider roles
- machine identities when asynchronous/runtime boundaries require them

## Observability

- OpenTelemetry instrumentation
- OpenTelemetry Collector
- structured JSON logs
- Prometheus metrics
- Grafana dashboards
- Tempo traces
- optional Loki only if log aggregation adds real value
- Azure Monitor / Application Insights as a deployment backend without coupling application semantics to Azure

## Testing and performance

- Jest / TypeScript test tooling
- Supertest
- Testcontainers
- real PostgreSQL integration and concurrency tests
- RabbitMQ integration / failure tests
- Redis integration tests where Redis is introduced
- k6 smoke / target / stress / spike / soak / breakpoint workloads
- machine/environment fingerprints for benchmark evidence

## Delivery

- Docker
- local focused verification commands
- GitHub-hosted Actions as the default remote CI authority
- optional future Azure self-hosted runner only if an actual workload justifies it
- Azure Container Registry for release images
- Azure deployment profile
- immutable image digests
- SBOM
- vulnerability scanning
- provenance / signing where introduced by the roadmap
- controlled secrets and credential rotation

## AI

- provider-neutral AI port
- deterministic test model
- production adapter selected later
- structured outputs
- narrow tools
- user approval for mutation
- AI evaluations
- latency / token / cost telemetry
- prompt/tool security tests

---

# 4. Authority Model

Every technology has a declared job.

| Component | Owns | Must not own |
|---|---|---|
| PostgreSQL | authoritative business state, durable constraints, durable idempotency/audit/event state where designed | provider/UI/AI guesses |
| NestJS application layer | use-case orchestration and authorization gates | infrastructure-specific truth |
| Domain | business invariants and deterministic decisions | NestJS, Prisma, HTTP, RabbitMQ, Redis, Azure, model SDKs |
| Prisma | persistence mapping and DB access | domain rules |
| RabbitMQ | asynchronous transport | exactly-once claims, business authority |
| Redis | ephemeral acceleration/coordination | durable business truth |
| OIDC provider | cryptographic external identity | ProcureFlow tenant membership or product permissions |
| Next.js | presentation and user interaction | authorization or business authority |
| OpenTelemetry | observation | correctness |
| AI model | proposal / extraction / read-only assistance under policy | mutation authority, tenant selection, authorization |
| Azure | runtime/deployment platform | domain semantics |

The core rule is:

> PostgreSQL owns authoritative state. RabbitMQ transports. Redis accelerates. OpenTelemetry observes. AI proposes. UI presents.

---

# 5. Enterprise Lineage and Metadata Contract

ProcureFlow should make a business action traceable from the inbound request through the database transaction, emitted event, broker delivery, consumer effect, audit record, and distributed trace.

Do not add identifiers as decoration. Every identifier must have one documented semantic meaning.

## Request and actor context

Potential fields:

```text
requestId
correlationId
traceId
spanId
actorId
actorType
sessionId
tenantId
```

Semantics:

- `requestId` - one inbound transport request.
- `correlationId` - one logical business journey that may cross processes and messages.
- `traceId` - one distributed observability trace.
- `spanId` - one unit of work inside the trace.
- `actorId` - canonical internal identity that caused or authorized the action.
- `actorType` - human, machine, or another explicitly supported actor class.
- `sessionId` - authenticated session reference when relevant.
- `tenantId` - canonical ProcureFlow tenant/organization identity. Avoid parallel competing tenant identifiers.

## Command context

Potential fields:

```text
commandId
commandType
idempotencyKey
requestFingerprint
expectedAggregateVersion
authorizationDecisionId
policyVersion
```

Semantics:

- `commandId` - durable identity of one business intent.
- `commandType` - stable command name.
- `idempotencyKey` - caller/business duplicate-protection key when the operation supports replay.
- `requestFingerprint` - canonical hash used to detect reused keys with changed input.
- `expectedAggregateVersion` - stale-write/concurrency guard when required.
- `authorizationDecisionId` - reference to the authorization decision that permitted execution when durable evidence is required.
- `policyVersion` - exact policy/rules version used for the decision when versioning is relevant.

## Aggregate context

Potential fields:

```text
aggregateType
aggregateId
aggregateVersion
```

Semantics:

- `aggregateType` - stable aggregate category.
- `aggregateId` - canonical business aggregate identity.
- `aggregateVersion` - monotonic concurrency/history version owned by the aggregate persistence model.

## Event and message context

Potential fields:

```text
eventId
eventType
eventVersion
schemaVersion
causationId
correlationId
occurredAt
recordedAt
producer
payloadHash
outboxId
messageId
consumerId
```

Semantics:

- `eventId` - immutable identity of one logical event.
- `eventType` - stable semantic event name.
- `eventVersion` - semantic evolution version of that event contract.
- `schemaVersion` - serialization/envelope schema version required to decode the payload safely.
- `causationId` - the command/event/message that directly caused this event.
- `correlationId` - preserves the larger business journey across boundaries.
- `occurredAt` - trusted time the domain event occurred.
- `recordedAt` - durable persistence time when relevant.
- `producer` - stable producing service/module identity.
- `payloadHash` - canonical fingerprint for integrity/duplicate-conflict checks where useful.
- `outboxId` - local durable publication record identity.
- `messageId` - broker message identity when distinct from `eventId`.
- `consumerId` - stable logical consumer name for inbox scope.

## Important distinction

`correlationId`, `causationId`, `traceId`, `commandId`, and `eventId` are not aliases.

They answer different questions:

```text
correlationId -> what business journey is this part of?
causationId   -> what directly caused this?
traceId       -> what runtime execution path did telemetry observe?
commandId     -> what durable business intent was issued?
eventId       -> what immutable business/integration fact was emitted?
```

The project should preserve these meanings consistently across HTTP, database records, logs, traces, outbox envelopes, broker headers, inbox records, and downstream projections.

---

# 6. Repository Is Evidence

ProcureFlow must never ask a reviewer to trust a README claim that could have been proven.

Examples:

```text
Claim: tenant isolation
Proof: RLS migration + restricted runtime role + cross-tenant negative tests + pooled-connection leakage test

Claim: reliable async processing
Proof: outbox transaction + publisher confirm + lost-confirm duplicate + inbox dedupe + crash-after-commit-before-ack replay

Claim: concurrency safety
Proof: deterministic race test + database constraint/version/lock + deadlock/serialization fixture + bounded retry evidence

Claim: observable system
Proof: correlated HTTP -> DB -> outbox -> broker -> consumer trace + metrics + structured logs + dashboard

Claim: scalable
Proof: machine fingerprint + workload definition + measured latency/error/throughput + DB/broker diagnostics + sustainable plateau

Claim: AI safety
Proof: structured schema + denied mutation/tool tests + cross-tenant negative test + eval corpus + human approval boundary
```

Never fabricate:

- production traffic;
- benchmark values;
- provider access;
- security review;
- CI execution;
- test output;
- deployment success;
- external review approvals.

Synthetic, local, cloud-test, and production evidence must be labeled honestly.

---

# 7. Repository Ownership and Execution Contract

## Maintainer

The maintainer controls repository history and final engineering authority.

The maintainer owns:

- `git` commands;
- `gh` commands;
- issue creation;
- branch creation;
- staging;
- commits;
- pushes;
- PR creation/update/Ready transitions;
- merge;
- release decisions;
- acceptance/rejection of review findings;
- scope decisions;
- final technical claims.

## Automation and Execution Boundaries

Automation may, when explicitly invoked:

- inspect approved repository files;
- explain the current architecture;
- produce an implementation plan;
- propose tests;
- implement an approved bounded slice;
- run approved non-Git verification commands;
- analyze failures;
- perform cross-verification;
- perform a risk and failure-mode review;
- apply only accepted findings;
- report changed files and exact verification results.

Automation must not:

- execute `git`, `gh`, `hub`, or manipulate `.git` (including indirectly through scripts or tools);
- create, delete, or rename branches;
- stage files;
- commit;
- push;
- open, edit, or merge PRs;
- change GitHub repository settings;
- silently broaden scope;
- implement before a plan is approved when a plan-only gate is required;
- fix rejected/deferred findings;
- claim tests or evidence that were not actually executed;
- replace ambiguous maintainer decisions with assumptions.

The workflow maintains strict boundaries:

> Implementation occurs in bounded slices. The maintainer controls authority, history, scope, evidence, and merge.

---

# 8. Standard PR Document Contract

Every implementation PR receives one canonical Markdown workflow file.

Recommended location:

```text
docs/workflows/PF-XX-short-title.md
```

Every workflow file contains the following sections.

## 8.1 Problem

State the concrete missing capability, unsafe behavior, operational gap, or engineering risk.

## 8.2 Outcome

State exactly what must be observable after merge.

## 8.3 Issue identity

Record:

```text
Issue number
Project/roadmap ID
PR title
Branch name
Dependencies
Risk labels
```

## 8.4 Scope / non-goals

List exact in-scope behavior and explicit exclusions.

## 8.5 Authority / invariants

Define:

- authoritative state;
- trusted inputs;
- untrusted inputs;
- who may cause transitions;
- invariants that must survive concurrency and failure;
- what UI/cache/broker/provider/AI cannot decide.

## 8.6 Architecture

Show:

- current architecture relevant to the issue;
- architecture after the PR;
- allowed dependencies;
- forbidden dependencies;
- expected file/package boundaries.

## 8.7 Contracts

Define exact contracts that change:

- HTTP;
- domain;
- application commands/queries;
- persistence;
- database constraints;
- events/messages;
- errors;
- schema/versioning;
- telemetry where part of the public operational contract.

## 8.8 Failure modes

Enumerate relevant failure behavior, including where applicable:

- invalid input;
- duplicate input;
- stale version;
- concurrent requests;
- timeout;
- process crash;
- dependency outage;
- retry;
- partial result;
- ambiguous outcome;
- poison message;
- replay;
- malformed external/AI output.

## 8.9 Security

Define:

- authentication;
- authorization;
- tenant isolation;
- secret handling;
- sensitive data handling;
- abuse cases;
- redaction;
- negative security tests.

## 8.10 Observability

Define before implementation:

- logs;
- metrics;
- traces;
- correlation/causation propagation;
- span attributes;
- health/readiness impact;
- dashboards/alerts where applicable;
- forbidden sensitive/high-cardinality labels.

## 8.11 Test plan

Name exact test classes relevant to this PR.

## 8.12 Benchmark expectations

Only when performance matters, define:

- workload;
- environment fingerprint;
- metrics;
- thresholds or comparison method;
- warmup;
- sample duration;
- failure criteria;
- evidence format.

Never place invented benchmark results into the workflow.

## 8.13 Migration / compatibility

When applicable, define:

- expand/migrate/validate/cutover/contract stage;
- old/new compatibility window;
- lock/statement timeout expectations;
- backfill/recovery behavior;
- rollback honesty.

## 8.14 Evidence plan

Define exactly what real evidence must exist before completion.

## 8.15 Implementation sequence

Specify exact implementation slices and RED/GREEN/hardening order.

## 8.16 Exact commits

Every slice specifies:

- files expected in the commit;
- required verification before staging;
- exact staging inspection;
- intended commit message;
- why the commit boundary exists.

## 8.17 Git / GitHub workflow

Place exact commands at the exact lifecycle point rather than collecting Git commands at the end.

## 8.18 Implementation guidance

Include plan-only, implementation, verification, risk-and-failure-mode-review, and accepted-finding guidance as appropriate.

## 8.19 Review and finding triage

Define the review checklist and disposition model.

## 8.20 Final verification

Define focused tests, repository-wide checks, GitHub-hosted/self-hosted checks where required, and diff inspection.

## 8.21 Merge and post-merge proof

Define Ready gate, squash merge, `main` verification, deployment/synthetic checks when applicable, evidence capture, and issue closure.

## 8.22 Learning notes

Important steps include a short explanation of:

- why this step occurs now;
- what risk it controls;
- what engineering concept it demonstrates;
- what would go wrong if skipped.

## 8.23 Next dependency

End with exactly what future PRs may now assume.

---

# 9. The PR Lifecycle

The default lifecycle is:

```text
understand current main
    -> create issue
    -> create issue-linked branch
    -> capture starting evidence
    -> create first reviewable contract/test/ADR slice
    -> verify
    -> maintainer inspects diff
    -> commit
    -> push
    -> open Draft PR early
    -> implementation plan pass
    -> maintainer approves/corrects plan
    -> implementation slice
    -> focused tests
    -> cross-verification
    -> maintainer diff inspection
    -> commit + push
    -> repeat bounded slices
    -> full local verification
    -> risk and failure-mode review
    -> finding triage
    -> accepted corrective slices
    -> regression + cross-verification
    -> final PR self-review
    -> hosted/self-hosted checks according to policy
    -> Ready for Review
    -> final checks
    -> squash merge
    -> verify main
    -> deployment/synthetic proof when relevant
    -> post-merge evidence
    -> close issue
```

The PR file must teach why every transition happens at that point.

---

# 10. Issue Creation Gate

Create the issue before implementation.

The issue should record:

```text
Problem
Outcome
Acceptance criteria
Scope
Non-goals
Authority / invariants
Data/contracts impact
Failure modes
Security/privacy impact
Test plan
Observability
Rollout/rollback when relevant
Evidence location
```

Why now:

> The issue captures intent before implementation choices make the solution look inevitable.

---

# 11. Branch Gate

Create one short-lived issue-linked branch after the issue exists.

The workflow file must provide the exact `gh issue develop` / branch naming commands that match the issue type.

Why now:

> The branch is implementation space for one coherent decision, not a parallel long-lived product line.

---

# 12. First Reviewable Slice and Draft PR Gate

Do not wait until the implementation is complete to create the review surface.

The preferred first commit is one of:

- failing test;
- contract fixture;
- issue/evidence snapshot;
- ADR/threat model;
- migration skeleton;
- measured baseline;
- repository policy contract.

After the first meaningful commit is pushed, open a Draft PR unless the PR itself is establishing that mechanism and requires a documented exception.

Why now:

> The Draft PR becomes the evolving record of design, risk, evidence, and review rather than a description written after the work is finished.

---

# 13. Implementation Plan Gate

Before a non-trivial implementation slice, formulate an implementation plan.

Canonical shape:

```text
You are working on ProcureFlow PF-XX.

Do not modify files.
Do not execute git, gh, hub, or any Git/GitHub operation.

Read:
- the issue snapshot;
- the current workflow file;
- relevant ADRs;
- existing contracts/packages/tests;
- current repository conventions;
- prior evidence this PR depends on.

Then provide:
1. Current behavior and exact reusable contracts.
2. Proposed authority/invariant model.
3. Exact files to create or modify.
4. Exact database/HTTP/event/schema changes where relevant.
5. Failure and concurrency behavior.
6. Security/tenant impact.
7. Observability impact.
8. Exact test plan.
9. Migration/compatibility impact where relevant.
10. Ambiguities requiring maintainer decision.
11. Explicitly deferred scope.

Do not implement until the plan is approved.
```

The workflow file should customize this list for the PR rather than blindly copying generic prompts.

---

# 14. Implementation-Plan Review Gate

The maintainer reviews the plan and explicitly decides:

```text
APPROVED AS WRITTEN
APPROVED WITH CORRECTIONS
REJECTED / REPLAN
```

Ambiguities are resolved before implementation.

Why now:

> Implementation plans are proposals, not authority. This is the architecture/scope checkpoint before code increases switching cost.

---

# 15. Implementation Slice Contract

Every implementation slice must be bounded enough to review independently.

Each slice specifies:

```text
Purpose
Allowed files
Forbidden scope
Expected test state before change
Implementation requirements
Exact focused verification
Cross-verification
Expected diff shape
Commit boundary
```

When TDD applies:

```text
RED
-> prove the missing behavior/failure
-> inspect the failing reason
-> commit the test/contract when that history is useful

GREEN
-> smallest correct implementation
-> focused verification
-> inspect diff
-> commit

HARDEN
-> negative/concurrency/security/failure cases
-> verify
-> commit when coherent
```

Not every documentation/infrastructure change requires artificial RED/GREEN theater. The workflow must use the appropriate proof for the risk.

---

# 16. Cross-Verification / Counter-Verification

Cross-verification is separate from implementation.

Its purpose is to try to falsify the claim that the slice is correct.

For every meaningful slice, ask:

```text
1. Does the implementation actually satisfy the acceptance contract?
2. Is the authoritative invariant enforced at the correct layer?
3. Can a second path bypass it?
4. What negative input should fail?
5. What concurrent schedule could break it?
6. What duplicate/retry/replay could create a second effect?
7. What dependency failure changes behavior?
8. Did a new framework/infrastructure dependency leak across architecture boundaries?
9. Did telemetry accidentally become correctness-critical?
10. Did tenant/actor/correlation/causation/version metadata survive the boundary correctly?
11. Are errors mapped honestly rather than hidden?
12. Did the tests prove the real behavior or only the mock?
```

The cross-verification prompt must not edit files.

A finding discovered here either:

- blocks the slice;
- becomes the next corrective slice;
- is explicitly deferred with a reason and issue.

---

# 17. Exact Commit Discipline

Feature-branch commits are part of the learning record even though `main` uses squash merge.

Each commit should represent one reviewable engineering step.

Typical examples:

```text
test(scope): reproduce duplicate mutation
feat(db): enforce supplier uniqueness
feat(scope): create supplier through repository port
test(concurrency): prove one winner under race
feat(events): persist supplier-created outbox event
test(failure): cover crash after commit before ack
docs(runbook): document containment and recovery
fix(scope): address review findings
```

Before every commit:

```bash
git status --short
git diff --stat
git diff
git add <intentional-files>
git diff --cached --stat
git diff --cached
git diff --check
```

Then commit with the exact message documented by the PR workflow.

Why:

> The workflow teaches intentional staging, coherent history, reviewable change boundaries, and the difference between branch history and the final squash history.

The repository maintainer executes all Git commands.

---

# 18. Push and Draft PR Evolution

Push after coherent commits rather than accumulating the whole PR locally.

The Draft PR body evolves throughout the branch.

It should eventually contain:

```text
Context / problem
Outcome
Architecture / authority boundaries
What changed
Data / migration compatibility
Contracts
Failure behavior
Security/privacy
Observability
Test evidence
Benchmark evidence when applicable
Deployment / rollout
Rollback / containment
Known limitations
Reviewer focus
Post-merge verification
```

The PR title must be suitable as the final squash commit subject.

---

# 19. Test Strategy

Tests are selected according to the claim being made.

## Unit / domain

Use for:

- pure invariants;
- deterministic policies;
- value objects;
- state transitions;
- error mappings;
- metadata propagation helpers.

## Property-based

Use when useful for:

- invariants across many values;
- ordering/canonicalization;
- money/allocation if introduced;
- state-transition properties;
- idempotent deterministic transformations.

## HTTP / contract

Use for:

- validation;
- status/error contracts;
- authentication behavior;
- pagination/cursor behavior;
- response schema compatibility.

## PostgreSQL integration

Use real PostgreSQL for claims involving:

- constraints;
- RLS;
- transactions;
- locking;
- isolation;
- concurrency;
- migrations;
- `SKIP LOCKED`;
- unique winner behavior;
- pool/context leakage.

Do not use SQLite or mocks to prove PostgreSQL semantics.

## RabbitMQ integration

Use real broker tests for claims involving:

- confirms;
- redelivery;
- manual ack;
- retry/dead-letter behavior;
- consumer reconnect;
- broker topology.

## Redis integration

Use only after Redis is introduced, and prove that Redis loss does not lose authoritative business state.

## E2E

Use for complete public journeys through actual process boundaries where reasonable.

## Concurrency laboratory

Use deterministic barriers or controlled schedules rather than arbitrary sleeps for critical races.

Cover where relevant:

- stale version races;
- duplicate commands;
- competing claims;
- deadlock injection;
- serialization failures;
- lock timeout behavior;
- bounded retry;
- fresh transaction per retry.

## Security tests

Cover:

- authentication failures;
- cross-tenant attempts;
- authorization denial;
- RLS bypass probes;
- secret/redaction tests;
- unsafe AI tool request;
- malicious structured input;
- untrusted header/context injection.

## Failure drills

Cover explicit crash and dependency boundaries, not just returned errors.

## Migration tests

Run migrations from:

- empty database;
- immediately previous supported schema;
- representative data where lock/rewrite behavior matters.

## Performance

Use k6 and supporting DB/broker diagnostics.

## AI evals

Use source-controlled fixtures for:

- valid extraction/proposal;
- missing information;
- ambiguous supplier;
- duplicate suggestion;
- malicious prompt content;
- cross-tenant request;
- mutation/tool escalation attempt;
- malformed model output;
- timeout / rate limit;
- excessive-cost scenario.

---

# 20. Observability Contract

Observability is a first-class engineering surface.

A representative supplier flow should become inspectable as:

```text
HTTP request
  -> authentication
  -> tenant resolution
  -> authorization
  -> optional Redis rate limit
  -> application command
  -> PostgreSQL transaction
       -> supplier state
       -> audit
       -> outbox
  -> HTTP response

publisher
  -> outbox claim
  -> RabbitMQ publish
  -> publisher confirm

consumer
  -> RabbitMQ delivery
  -> inbox
  -> projection update
  -> commit
  -> acknowledgement
```

The trace/log/message lineage should preserve the appropriate identifiers across these boundaries.

## Logging

Structured logs should prefer bounded fields such as:

```text
timestamp
level
service
environment
requestId
correlationId
traceId
spanId
tenant-safe reference
operation
outcome
durationMs
```

Never log:

- secrets;
- raw authorization headers;
- tokens;
- sensitive AI prompts/outputs without an explicit safe evidence policy;
- unbounded payloads.

## Metrics

Labels must remain bounded.

Do not use high-cardinality values such as raw tenant IDs, supplier IDs, request IDs, trace IDs, or user IDs as metric labels.

## Traces

Use trace/span attributes for operational investigation while applying the same sensitive-data policy.

## Correctness boundary

> Logging, metrics, tracing, dashboards, and alerts must never be required for a business transaction to remain correct.

---

# 21. AI Engineering and Authority Boundary

AI is a first-class ProcureFlow engineering track, not a decorative API call.

The portfolio goal is to demonstrate that model-assisted behavior can be useful while remaining bounded by deterministic authorization, tenant isolation, schema validation, ordinary application commands, and auditable evidence.

A preferred shape is an AI Supplier Assistant:

```text
human input / authorized business context
  -> provider-neutral AI port
  -> deterministic test model OR production provider adapter
  -> strict structured output
  -> schema validation
  -> optional typed read-only tools
  -> tenant/authz validation outside the model
  -> human review when mutation is proposed
  -> ordinary authoritative application command
  -> PostgreSQL / audit / outbox
```

The model may:

- extract supplier fields;
- identify missing data;
- suggest normalized values/tags;
- compare/search suppliers through typed read-only tools;
- suggest possible duplicates;
- explain deterministic policy or validation results;
- draft a proposed change for human review.

The model may not:

- choose or infer the authoritative tenant;
- grant/revoke membership;
- make authorization decisions;
- bypass PostgreSQL RLS;
- create/update/delete authoritative business state directly;
- write to PostgreSQL;
- publish directly to RabbitMQ;
- bypass idempotency/concurrency rules;
- accept its own proposal;
- broaden its tool scope;
- turn retrieved text into trusted instructions.

## Provider boundary

Application/domain code depends on a provider-neutral AI port.

The roadmap should include:

```text
deterministic test model
production provider adapter
strict structured output schema
model/provider error taxonomy
timeout/cancellation
bounded retry where semantically safe
fallback/degraded behavior
```

Normal CI must not require a paid model provider.

Paid/live evaluations are deliberate, separately triggered, and honestly labelled.

## AI lineage

Every model/provider interaction should preserve safe lineage such as:

```text
inputEvidenceIds / inputHash
promptVersion
systemPolicyVersion
modelProvider
modelVersion
schemaVersion
toolDefinitionsVersion
tool requests/results references
parsed proposal
validation result
authorization/policy result
human accept/reject/edit decision
final command linkage
latency
token usage
estimated/actual cost where available
evaluation result
traceId
```

Raw sensitive prompts, retrieved documents, tool results, and model outputs must not be copied blindly into logs, traces, evidence, or long-term storage.

## AI evaluation contract

The AI phase must eventually prove at least:

- valid structured extraction;
- malformed structured output;
- hallucinated identifiers;
- prompt injection;
- hidden instructions inside retrieved content;
- cross-tenant context attempts;
- unauthorized tool requests;
- unsafe tool arguments;
- provider timeout;
- provider 429/5xx;
- schema drift;
- abstention/uncertainty behavior;
- repeated/cost-loop containment;
- human confirmation before durable mutation;
- fallback/degraded behavior.

AI evaluations, latency, token usage, and cost are engineering evidence. They do not grant the model authority.

---

# 22. Benchmark Discipline

Performance claims are made only after measurement.

Every benchmark records:

```text
commit / image digest
machine / VM fingerprint
CPU / RAM
OS / container runtime
Node version
PostgreSQL version/configuration
RabbitMQ version/configuration
Redis version/configuration when used
process topology
dataset size
workload definition
auth/RBAC/RLS state
concurrency
warmup
measurement duration
error rate
throughput
p50/p95/p99 latency
DB diagnostics
broker diagnostics
outbox drain
consumer catch-up
known limitations
```

Workload classes should include where relevant:

```text
smoke
target
stress
spike
soak
breakpoint
```

The sustainable operating limit must be derived from validated capacity rather than guessed.

Benchmark results must clearly state whether the environment is local, self-hosted CI, Azure test, or another controlled environment.

---

# 23. GitHub Actions and Runner Strategy

CI evolves with the repository rather than appearing as a giant finished pipeline on day one.

ProcureFlow intentionally does **not** use local `act`.

Maintaining a second simulator of GitHub Actions would add another execution surface without becoming merge authority. Local commands verify repository behavior; GitHub-hosted Actions verify the committed workflow on GitHub infrastructure as the default remote CI authority.

## Local verification

Use focused repository-owned commands as the fast feedback path:

```text
focused package tests
repository verification
build/smoke commands
Docker/Testcontainers where practical
```

Local execution is necessary feedback but is not remote CI evidence.

## GitHub-hosted jobs

GitHub-hosted Actions are the normal remote CI authority for cheap/frequent validation such as:

- formatting;
- lint;
- type checking;
- architecture/static checks;
- unit tests;
- lightweight contract tests;
- integration tests that fit normal hosted-runner cost/time limits;
- protected PR/default-branch checks once introduced.

A GitHub-hosted failure remains a failure. The self-hosted runner must not be used to bypass a failed required hosted check.

## Optional future Azure self-hosted runner

A self-hosted Azure runner is strictly an optional future possibility if an actual workload later proves GitHub-hosted runners insufficient or impractical.

Currently:
- there is no registered self-hosted runner;
- the Azure VM is intentionally powered OFF to prevent unnecessary compute credit consumption;
- ProcureFlow is not planning, enabling, registering, testing, documenting, or operating a self-hosted runner in PF-01;
- PF-01 will not start or operate the Azure VM and will not intentionally consume Azure VM compute for this work;
- GitHub-hosted Actions will become the normal CI authority in PF-04; self-hosted execution remains deferred unless justified by evidence at that time.

If an Azure runner is ever justified by a real heavy workload, it must never automatically execute arbitrary untrusted fork code.

## Existing pre-governance Azure workflows

Before PF-01, two manual `workflow_dispatch` workflows were committed directly to `main`:
- `.github/workflows/azure-runner-smoke.yml`
- `.github/workflows/self-hosted-direct-test.yml`

They are classified strictly as:
1. historical pre-governance artifacts;
2. possible technical debt to revisit later (e.g. moving action tags, top-level OIDC permission scope);
3. NOT current PF-01 scope.

PF-01 does not modify, run, expand, or operationalize them.

Each PR workflow document states exactly which verification classes apply:

```text
LOCAL
GITHUB_HOSTED
MANUAL_FAILURE_DRILL
PERFORMANCE_ENVIRONMENT
DEPLOYED_AZURE
```

---

# 24. Azure Delivery Direction

The current cloud direction is Azure.

The application remains portable at the architecture boundary, but the portfolio should demonstrate a real release path rather than stopping at local Docker.

Expected direction:

```text
source
  -> local verify
  -> GitHub Actions
  -> production image build
  -> SBOM / scan / provenance / signing as introduced
  -> Azure Container Registry
  -> immutable image digest
  -> Azure deployment
  -> migration step
  -> readiness / synthetic verification
  -> telemetry verification
  -> rollback / containment rehearsal
```

Do not couple domain/application code directly to Azure APIs merely because Azure hosts the deployment.

---

# 25. Risk and Failure-Mode Review Gate

After implementation and normal verification, conduct a comprehensive review pass.

The reviewer must not edit files.

Canonical shape:

```text
Review ProcureFlow PF-XX against backend, data-integrity,
security, distributed-systems, observability, testing, and operability reviewer.

Do not edit files.
Do not execute git, gh, hub, or any Git/GitHub command.

Review the complete PR, not only the latest commit.

Check specifically for:
- invariant enforced only in application code when DB authority is required;
- cross-tenant escape;
- authorization bypass;
- stale/concurrent update bugs;
- duplicate side effects;
- incorrect idempotency semantics;
- retrying a non-retryable condition;
- database/network/broker/AI side effects inside the wrong transaction boundary;
- incorrect RabbitMQ acknowledgement/confirm assumptions;
- Redis becoming authoritative;
- missing correlation/causation/version propagation;
- high-cardinality or sensitive telemetry;
- tests proving mocks rather than real infrastructure semantics;
- unsafe migration/compatibility behavior;
- missing failure drill;
- unsupported performance/security/production claims;
- architecture dependency violations;
- unnecessary scope expansion.

Classify findings:
BLOCKER
IMPORTANT
OPTIONAL

For every finding provide:
- exact file and section;
- concrete failure scenario;
- smallest correction;
- exact proving test.

Do not invent findings merely to produce feedback.
```

Each PR customizes the checklist to its risk surface.

---

# 26. Finding Triage

Persist review findings under the PR evidence directory.

Every finding receives exactly one disposition:

```text
ACCEPTED
REJECTED WITH REASON
DEFERRED WITH LINKED ISSUE
```

Rules:

- `ACCEPTED` means it is inside this PR's correctness boundary and will be fixed.
- `REJECTED WITH REASON` means the reviewer finding is incorrect or inappropriate; record why.
- `DEFERRED WITH LINKED ISSUE` means it is valid but outside this PR's coherent scope; create a real issue before calling it deferred.

No finding disappears silently.

---

# 27. Corrective Slice Gate

Implement only accepted findings.

Canonical shape:

```text
Implement only the ACCEPTED PF-XX findings recorded in the review evidence.

Do not execute git, gh, hub, or any Git/GitHub operation.
Do not implement rejected or deferred findings.
Do not expand scope.

For each accepted finding:
- make the smallest correct change;
- add/update the exact proving test;
- run focused verification;
- report changed files and exact results.
```

The maintainer then inspects, cross-verifies, stages, commits, and pushes intentionally.

---

# 28. Final Verification Gate

Before Ready for Review, the PR workflow specifies the exact final matrix.

Typical shape:

```text
focused tests
unit/domain
integration
contract
security
concurrency/failure
migration checks where relevant
AI evals where relevant
repository verify
build
clean-tree/generated-drift checks
GitHub-hosted/self-hosted checks according to policy
full PR diff inspection
commit history inspection
secret/sensitive-data inspection
```

Do not claim a test class that does not yet exist in the repository.

The roadmap introduces verification capabilities incrementally.

---

# 29. Ready-for-Review Gate

A Draft PR becomes Ready only when:

- acceptance criteria are satisfied;
- expected tests pass;
- required failure/negative evidence exists;
- review findings are triaged;
- accepted findings are fixed and reverified;
- the complete diff has been inspected;
- documentation/ADR/runbook changes are complete;
- PR description matches the actual implementation;
- known limitations are honest;
- required CI level has passed.

If a new blocker appears, return the PR to Draft.

---

# 30. Merge Gate

ProcureFlow uses squash merge for the normal path.

Before merge:

- confirm the PR title is a correct squash subject;
- confirm issue linkage;
- inspect complete PR diff;
- inspect checks;
- confirm no unresolved accepted finding;
- confirm no accidental generated/secret files;
- confirm rollback/containment statement where relevant.

The branch may contain multiple learning-oriented commits.

`main` receives one coherent squash commit representing the PR decision.

---

# 31. Post-Merge Proof

Merged is not done.

After merge:

```text
switch to main
fetch/pull
confirm expected squash commit
run the documented post-merge verification
verify relevant GitHub workflow result
verify deployment/synthetic path when the PR affects runtime delivery
verify telemetry when relevant
capture final evidence
update runbook/ADR/case-study references
record limitations / next trigger
close issue only after evidence exists
```

---

# 32. Evidence Directory Standard

Each substantive PR receives:

```text
docs/evidence/PF-XX/
  issue.md
  before.md
  implementation-notes.md
  architecture.md                 # when useful
  test-output.txt
  negative-test-output.txt        # when applicable
  concurrency-output.txt          # when applicable
  security-output.txt             # when applicable
  failure-drill.md                # when applicable
  benchmark.md                    # when applicable
  migration-evidence.md           # when applicable
  trace-evidence.md               # when applicable
  github-actions.md               # run links/IDs and classification
  review-findings.md
  finding-resolution.md
  pr-description.md
  post-merge.md
  limitations.md
```

Not every PR needs every file.

Evidence files are created only when meaningful and should never contain fabricated success output.

---

# 33. Learning Format Inside Every Workflow

The workflow is also a craft-training document.

For important steps use this mini-format:

```text
Why now
  Why this step belongs at this exact lifecycle point.

Do
  Exact command/change.

Expected
  Observable result.

If it fails
  What to inspect before continuing.

What this teaches
  The engineering/Git/GitHub concept being practiced.
```

Do not merely provide shell commands without explaining the engineering reason for their position in the lifecycle.

---

# 34. Failure-First Culture

Where relevant, every PR asks how the system behaves under deliberate failure.

The overall project should eventually demonstrate cases such as:

```text
duplicate HTTP request
concurrent supplier creation
stale aggregate version
cross-tenant read/write
membership revoked
permission denied
PostgreSQL unavailable
lock timeout
deadlock
serialization failure
publisher crash before publish
publisher lost-confirm duplicate
RabbitMQ outage
duplicate broker delivery
consumer crash before DB commit
consumer crash after DB commit before ACK
poison message
Redis outage
AI timeout
AI malformed structured output
AI unauthorized tool request
migration interruption
credential rotation
deployment rollback
restore/recovery exercise
```

Not all failures belong in one PR. Each enters the roadmap at the first point it can be proven meaningfully.

---

# 35. Architecture Rule: Pragmatic Clean / Hexagonal

Use ports/adapters where they protect a real boundary.

Preferred dependency direction:

```text
presentation
    -> application
        -> domain

infrastructure implements application/domain ports
```

The domain/application core should not import:

- NestJS;
- Prisma;
- RabbitMQ SDKs;
- Redis SDKs;
- Azure SDKs;
- model provider SDKs;
- Next.js;
- HTTP framework DTO decorators.

Avoid architecture theater such as unnecessary factories, generic base repositories, interfaces for every class, or abstractions without a real alternative/testability/authority boundary.

The goal is understandable dependency control, not maximum layer count.

---

# 36. Database Discipline and Tenant Isolation

Prisma remains a tool, not the owner of database semantics.

For every migration that matters:

- inspect generated SQL;
- reason about constraints;
- reason about locks and rewrites;
- use PostgreSQL-native SQL when required;
- test on real PostgreSQL;
- record compatibility expectations;
- do not use `db push` as production migration history.

Later roadmap stages should explicitly demonstrate:

```text
expand
-> migrate/backfill
-> validate
-> cut over
-> contract
```

and a recovery/restore rehearsal.

## RLS decision

ProcureFlow retains PostgreSQL Row-Level Security as a defense-in-depth tenant-isolation boundary.

RLS is **not** the product authorization system.

Authority remains separated:

```text
OIDC provider
    -> verified external identity

ProcureFlow identity/membership layer
    -> internal user + organization membership

NestJS/application policy
    -> business authorization decision

trusted tenant transaction context
    -> current tenant for this unit of work

PostgreSQL RLS
    -> row-level tenant isolation
```

RLS answers:

```text
May this database session read/write rows belonging to tenant X?
```

RLS does not answer:

```text
May this user invite an administrator?
May this actor modify a supplier?
Does this command satisfy business policy?
May an AI proposal become a durable mutation?
```

Introduce RLS only after identity, membership, tenant resolution, and a restricted runtime database role exist.

The eventual RLS proof must include:

- tenant A cannot read tenant B;
- tenant A cannot write/update/delete tenant B;
- missing tenant context fails closed;
- forged tenant IDs fail;
- pooled connections do not leak tenant context;
- rollback does not leak tenant context;
- background consumers establish tenant context explicitly;
- migration/admin roles are distinct from runtime roles;
- runtime role does not silently bypass RLS.

---

# 37. Messaging Discipline

Never claim exactly-once delivery from RabbitMQ.

The intended guarantee is:

> RabbitMQ delivery is at least once; ProcureFlow makes supported local effects idempotent through durable database state, event identity/fingerprints, constraints, and transaction boundaries.

Important cases to prove over the roadmap:

- business mutation + outbox atomicity;
- publisher claim contention;
- persistent publication;
- publisher confirms;
- lost-confirm duplicate publication;
- consumer-scoped inbox;
- same event ID + same payload replay;
- same event ID + changed payload conflict/quarantine;
- DB commit before ACK;
- crash after DB commit before ACK;
- bounded retry;
- poison message / DLQ.

---

# 38. SLO and Operability Direction

ProcureFlow should eventually define real SLOs for the behavior it actually implements, such as:

- API availability;
- API latency for selected endpoints;
- asynchronous projection freshness;
- outbox backlog age;
- consumer backlog/catch-up;
- dependency readiness.

Alerts must map to runbooks and operator actions.

Failure injection should prove alert/runbook behavior where practical.

Do not add SLOs before the corresponding telemetry and user journey exist.

---

# 39. Public Portfolio Standard

The final repository must provide a fast path for a reviewer who will not read every PR.

The eventual v1 portfolio front door should include:

```text
what ProcureFlow proves
architecture diagram
authority/invariant diagram
5-minute local demo
end-to-end request/event sequence
security/tenant model
selected flagship PRs
observability screenshots/evidence
benchmark methodology + measured results
failure drills
AI boundary/evals
deployment architecture
migration/recovery evidence
known limitations
explicit non-goals
v1 release/case study
```

The README should link claims to evidence rather than repeat marketing language.

---

# 40. Roadmap Evolution Rule

The existing ProcureFlow PDF documents are valuable source material, but they are no longer the canonical execution format.

Use them to preserve:

- detailed implementation knowledge;
- existing TDD sequences;
- exact commands worth retaining;
- Git/GitHub teaching moments;
- current PR boundaries;
- existing test/failure/benchmark plans.

Use the stronger ProcureMesh Markdown workflows to improve:

- explicit scope boundaries;
- authority/invariants;
- architecture contracts;
- implementation plan gates;
- risk and failure-mode review;
- bounded implementation prompts;
- finding triage;
- evidence discipline;
- cross-verification;
- failure semantics;
- migration/concurrency rigor.

Do not blindly copy ProcureMesh product scope into ProcureFlow.

ProcureFlow's current public sequence treats PF-01 through PF-07 as **Foundation Release 0**. PF-07 is the first complete business vertical slice, not project completion.

After PF-07, the roadmap expands engineering depth rather than procurement product breadth. Expected later groups include:

```text
identity / memberships / tenant context / authorization / RLS
supplier domain / audit / idempotency / concurrency
outbox / RabbitMQ / inbox / projection / bounded Redis
OpenTelemetry / dashboards / SLOs / runbooks / failure drills
AI gateway / deterministic model / evals / retrieval / typed tools / HITL / AI security / AI telemetry
migration evolution / recovery / performance / capacity
supply chain / ACR / Azure deployment / rollback / public v1 case study
```

The exact PR count is not a target. Split or combine only along coherent authority, risk, rollback, and evidence boundaries.


Before implementation begins, rewrite and review the ProcureFlow roadmap one PR at a time under this protocol.

---

# 41. Per-PR CI Evolution Rule

Every PR must document what CI capability exists at that point in history.

Do not write future CI as though it already exists.

For example:

```text
early repository PRs
  -> shell/repository checks only

TypeScript tooling PR
  -> formatting/lint/type/unit foundations

API PR
  -> API test/build/process smoke

CI PR
  -> GitHub-hosted Actions workflow

PostgreSQL PRs
  -> Testcontainers / migration integration

RabbitMQ PRs
  -> broker integration/failure tests

observability PRs
  -> telemetry contract/synthetic checks

concurrency PR
  -> deterministic concurrency lab

capacity PR
  -> k6 benchmark workload

deployment PR
  -> image/SBOM/scan/ACR/deploy checks
```

This evolution is part of the hiring signal.

---

# 42. Standard PR Completion Checklist

A PR is complete only when all applicable items are true.

## Intent

- [ ] Issue exists and still matches the implementation.
- [ ] Scope/non-goals are explicit.
- [ ] Authority/invariants are explicit.

## Design

- [ ] Architecture boundary is clear.
- [ ] Contracts are versioned where required.
- [ ] Failure behavior is explicit.
- [ ] Security/tenant impact is reviewed.
- [ ] Observability impact is defined.

## Implementation

- [ ] Implementation plan was approved where required.
- [ ] Work landed in bounded slices.
- [ ] Maintainer inspected every meaningful diff.
- [ ] Commits match documented boundaries.

## Verification

- [ ] Focused tests pass.
- [ ] Required real-infrastructure tests pass.
- [ ] Negative/counter verification passes.
- [ ] Failure/concurrency/security tests pass where applicable.
- [ ] Repository-wide verification passes.
- [ ] Hosted/self-hosted checks pass at the required level.

## Review

- [ ] Full PR self-review completed.
- [ ] Risk and failure-mode review completed where required.
- [ ] Findings triaged.
- [ ] Accepted findings fixed and reverified.

## Evidence

- [ ] Evidence contains only real executed results.
- [ ] Limitations are documented.
- [ ] PR description reflects final reality.

## Merge

- [ ] PR title is valid squash subject.
- [ ] Ready gate satisfied.
- [ ] Squash merged.
- [ ] Branch cleaned up.
- [ ] Main verified.
- [ ] Post-merge proof recorded.
- [ ] Issue closed only after post-merge evidence.

---

# 43. Governing Principle for Future Projects

This protocol is intended to be reusable.

The reusable loop is:

```text
Maintainer defines intent and authority
    -> Inspect and propose architecture
    -> Maintainer approves scope
    -> Implement a bounded slice
    -> Tests attempt to prove behavior
    -> Counter-verification attempts to falsify it
    -> Maintainer controls Git history
    -> Risk and failure-mode review evaluates the complete change
    -> Maintainer triages findings
    -> Fix accepted findings only
    -> Capture automated and manual evidence
    -> Maintainer decides readiness and merge
    -> Post-merge verification closes the loop
```

The objective is not to remove engineering judgment.

The objective is to make engineering judgment more explicit, repeatable, inspectable, and difficult to fake.

---

# 44. Next Step

Do not implement ProcureFlow yet.

The next step is to rewrite **PF-01 / GitHub Issue #1 - Repository Governance** into this Markdown format, using the existing ProcureFlow governance PDF as source material and importing only the workflow rigor that strengthens the same PR boundary.

PF-01 must itself establish enough of this protocol that later PRs can follow it honestly.
