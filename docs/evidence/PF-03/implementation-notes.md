# PF-03 Implementation Notes

These notes record technical design decisions, toolchain choices, dependency resolution strategies, and verification plans for **PF-03 — First NestJS Express API Through TDD**.

---

## 1. Dependency Resolution & Placement Strategy

PF-03 introduces the first executable HTTP application in the monorepo: `@procureflow/api` located in `apps/api/`.

### Dependencies
* **Runtime**:
  * `@nestjs/common`
  * `@nestjs/core`
  * `@nestjs/platform-express`
  * `reflect-metadata`
  * `rxjs`
* **Test & Dev**:
  * `@nestjs/testing`
  * `supertest`
  * `@types/supertest`

Dependencies required specifically by the API application will be placed in `apps/api/package.json` with exact pinning (zero `^`, `~`, `*` or floating ranges), maintaining workspace isolation. Shared root devDependencies remain at root.

---

## 2. TypeScript and Compiler Configuration for NestJS

NestJS relies on decorator metadata:
* `experimentalDecorators: true`
* `emitDecoratorMetadata: true`

`tsconfig.base.json` must be extended or configured to support decorator metadata, or configured specifically for packages utilizing NestJS decorators.
Root `tsconfig.json` and `tsconfig.build.json` will register `apps/api` in their project references.

---

## 3. Jest & SWC Configuration for NestJS

`@swc/jest` must be configured in `apps/api/jest.config.cjs` (or inherited from `jest.base.cjs`) with:
* `jsc.parser.decorators: true`
* `jsc.transform.legacyDecorator: true`
* `jsc.transform.decoratorMetadata: true`
This enables `@swc/jest` to properly transpile TypeScript classes decorated with `@Module()`, `@Controller()`, and `@Get()`.

---

## 4. HTTP Acceptance Contract & TDD Workflow

* **RED Phase**: Write `apps/api/test/health-live.e2e-spec.ts` using `@nestjs/testing` and `supertest`. Assert `GET /health/live` returns 200 with `{ status: "ok", service: "procureflow-api" }` and `GET /health/ready` returns 404. Capture genuine failure before implementation.
* **GREEN Phase**: Minimal controller/module satisfying the contract.
* **REFACTOR Phase**: Organize into clean `AppModule` and `HealthModule` / `HealthController`. Assert 100% coverage across runtime modules.

---

## 5. Production Bootstrap Lifecycle (`main.ts`)

* Factory: `NestFactory.create(AppModule)`
* Shutdown Hooks: `app.enableShutdownHooks()`
* Network Binding: HOST defaults to `0.0.0.0`, PORT defaults to `3000` (or `PORT` / `HOST` from env)
* Error Handling: Bootstrap failure catches errors, logs error name/message, and terminates process with `process.exit(1)`
* Signal Safety: Shutdown hooks are enabled only in production `main.ts`, never in unit/e2e test instances.

---

## 6. Reusable Process Smoke Authority (`scripts/api/smoke-compiled.mjs`)

* Executes `node apps/api/dist/main.js` over real loopback TCP.
* Uses an ephemeral port to prevent port collisions.
* Sends HTTP GET to `/health/live`, validates 200 OK and exact body.
* Sends `SIGTERM` to the child process and verifies bounded, clean exit.
* Tests bootstrap failure (e.g. port already bound) to prove non-zero process exit.
* Handles cleanup and SIGKILL fallback on any exception path.

---

## 7. Architecture Decision Record (ADR-0003)

Documents the selection of NestJS with Express as the initial HTTP adapter, the adapter-neutral controller rule, liveness/readiness separation, and comparison with Fastify.
