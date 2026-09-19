# ADR-0003: Use NestJS with Express as the Initial HTTP Application Architecture

* **Status:** Accepted
* **Date:** 2026-09-19
* **Decider:** Ali El Bousklaoui (@styxali)
* **Technical Scope:** Application framework, HTTP adapter, liveness boundary, and process lifecycle architecture

---

## Context

ProcureFlow requires a structured, production-grade backend architecture for its B2B procurement domain. Following the establishment of repository governance (PF-01) and the TypeScript/Jest quality baseline (PF-02), PF-03 introduces the initial executable HTTP application process (`@procureflow/api`).

The architecture must address several structural requirements:
1. **Architectural Modularity**: Clear separation of concerns, dependency injection, and modular encapsulation to support an evolving event-driven system without monolithic coupling.
2. **Predictable HTTP Adaptation**: A battle-tested, universally compatible HTTP adapter for Node.js that integrates seamlessly with existing ecosystem middleware and testing utilities.
3. **Adapter Neutrality**: Application business logic and controllers must not depend on underlying platform-specific request/response primitives.
4. **Resilient Health Probes**: A clean distinction between process liveness (is the HTTP process alive and handling traffic?) and future service readiness (are backing stores and dependencies operational?).
5. **Decoupled Verification**: In-process testing and out-of-process compiled runtime verification must be distinct and complementary layers.

---

## Decision

We adopt **NestJS** with the **Express adapter** (`@nestjs/platform-express`) as the initial application framework, governed by six core architectural invariants:

1. **NestJS as Core Application Framework**:
   * Provides the module hierarchy, dependency injection container, and lifecycle management.
   * Promotes domain isolation through cohesive modules (`AppModule`, `HealthModule`).

2. **Express as the Initial HTTP Adapter**:
   * Configured via `@nestjs/platform-express` as the default, battle-tested HTTP layer.
   * Offers unmatched ecosystem stability, straightforward middleware integration, and deterministic lifecycle behavior under Node.js.

3. **Adapter-Neutral Controller Rule**:
   * Controllers must never inject or interact with raw Express response objects (`@Res() res: Response`) or manipulate underlying socket handles directly.
   * Handlers return plain JavaScript objects or typed DTOs, delegating serialization and status code mapping entirely to NestJS decorators and framework interceptors.
   * This maintains clean architecture and preserves the freedom to switch HTTP engines in the future without modifying controller code.

4. **Strict Liveness vs. Readiness Separation**:
   * `GET /health/live` answers a single question: is the process running and able to serve an HTTP request?
   * Liveness must never ping or depend on external services (PostgreSQL, RabbitMQ, Redis, external APIs).
   * Readiness (`/health/ready`) is explicitly excluded in PF-03 and deferred until backing dependencies actually exist.

5. **Supertest HTTP Acceptance Layer**:
   * In-process acceptance tests use `@nestjs/testing` and `supertest` to test endpoints over virtual HTTP pipelines without binding external TCP ports during regular test runs.
   * Signal handlers and production process shutdown listeners are explicitly disabled during test executions.

6. **Compiled-Process Smoke Authority**:
   * Production bootstrap (`apps/api/dist/main.js`) is verified out-of-process via `scripts/api/smoke-compiled.mjs`.
   * Proves real TCP loopback binding, signal trapping (`SIGTERM`), graceful shutdown, port release, and non-zero exit on bootstrap failure.

---

## Alternatives Considered

### 1. Fastify (`@nestjs/platform-fastify`)
* **Evaluated**: Using Fastify as the underlying HTTP adapter instead of Express.
* **Analysis**: Fastify offers a modern schema-based architecture and is a fully supported alternative in NestJS. However, Express provides broader out-of-the-box compatibility with testing utilities, enterprise middleware, and standard NestJS ecosystem libraries. Because our controller layer is strictly adapter-neutral, migrating to Fastify in the future remains a viable option should specific routing or schema requirements warrant it. We make no unsubstantiated claims regarding throughput or latency differences between the two engines without empirical workload benchmarks.
* **Decision**: Defer Fastify; adopt Express as the stable, low-complexity default.

### 2. Bare Express / Koa / Native `node:http`
* **Evaluated**: Writing the backend directly with Express or native Node.js HTTP primitives without an overarching application framework.
* **Rejected**: Lacks structured dependency injection, modular encapsulation, and standardized lifecycle hooks. For an enterprise procurement domain with complex workflows, NestJS provides essential architectural scaffolding that prevents ad-hoc architectural drift.

---

## Consequences

### Positive
* **Deterministic Lifecycle**: Clear separation between production bootstrap (with signal traps) and isolated test instances (without signals).
* **High Developer Velocity**: Familiar, predictable decorators and module structures with strong community tooling.
* **Zero Leakage**: Strict adapter neutrality ensures business controllers remain pure and decouple domain logic from transport protocols.
* **Safe Operations**: Process smoke testing against compiled JavaScript ensures production deployment artifacts work over real TCP sockets.

### Trade-offs & Mitigations
* **Framework Weight**: NestJS introduces metadata reflection and container overhead.
  * *Mitigation*: Decorator compilation is optimized via SWC for development and unit testing, while production builds use strict TypeScript compiler references.
* **Testing Complexity**: NestJS applications require explicit `app.close()` handling to prevent lingering timers.
  * *Mitigation*: Enforce `pnpm --filter @procureflow/api test:open-handles` to verify zero handle leaks.

---

## Reconsideration Triggers

This policy will be formally re-evaluated if:
1. Workload profiling demonstrates that Express routing overhead becomes a verified bottleneck for ProcureFlow core throughput.
2. NestJS architectural patterns prove insufficiently flexible for future streaming or high-concurrency event-processing requirements.
