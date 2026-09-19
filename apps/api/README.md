# @procureflow/api

HTTP API service for ProcureFlow built with NestJS 11 and the Express platform adapter.

## Role

`@procureflow/api` serves as the primary synchronous HTTP application entry point. It manages process lifecycle, bootstrap configuration, and HTTP route handling.

## Runtime Configuration

Environment variables read at process bootstrap (`apps/api/src/main.ts`):

| Variable | Default | Description |
|---|---|---|
| `HOST` | `0.0.0.0` | Network interface host binding |
| `PORT` | `3000` | TCP port (must be a valid integer between 1 and 65535) |

Invalid port configurations cause the application to fail closed during bootstrap with a non-zero exit code (1) and log an error without leaking environment secrets.

## Current HTTP Surface

### `GET /health/live`

Process liveness probe indicating that the Node.js runtime and NestJS HTTP server are active and responsive.

**Response (`HTTP 200 application/json`):**

```json
{
  "status": "ok",
  "service": "procureflow-api"
}
```

### Liveness vs. Readiness Distinction

- **Liveness Only:** `GET /health/live` confirms only that the process is alive and able to accept HTTP connections. It intentionally has zero dependencies on external stores or downstream network services.
- **Readiness Intentionally Not Implemented:** `GET /health/ready` does not exist and returns `HTTP 404`. No dependency health checks, database probes, or readiness gates exist at this stage.

## Package Commands

All commands can be executed from the repository root via `pnpm --filter @procureflow/api <command>` or directly within `apps/api`:

```bash
# Typecheck TypeScript sources
pnpm --filter @procureflow/api typecheck

# Lint with ESLint flat config
pnpm --filter @procureflow/api lint

# Verify Prettier formatting
pnpm --filter @procureflow/api format:check

# Run in-process Jest tests
pnpm --filter @procureflow/api test

# Run Jest with V8 coverage
pnpm --filter @procureflow/api test:coverage

# Run Jest with open-handles detection
pnpm --filter @procureflow/api test:open-handles

# Build compiled JavaScript to dist/
pnpm --filter @procureflow/api build

# Start the compiled application (requires prior build)
pnpm --filter @procureflow/api start
```

*Note: A hot-reloading development server script (`dev`) is not yet implemented.*

## Test Lifecycle & Verification

1. **In-Process Acceptance (`apps/api/test/health-live.e2e-spec.ts`):**
   Uses `supertest` with NestJS `TestingModule` to test HTTP request handling, response headers, JSON payloads, and 404 rejection in memory without binding network ports.

2. **Compiled Process Smoke Test (`scripts/api/smoke-compiled.mjs`):**
   Spawns `apps/api/dist/main.js` as an independent child process on an ephemeral loopback port, issues a real loopback TCP HTTP request to `/health/live`, validates the JSON response, tests clean `SIGTERM` shutdown without dangling listeners, and executes a bootstrap failure drill.

## Explicit Non-Goals (Current Boundary)

The following capabilities are deliberately excluded from `@procureflow/api` at this foundation stage:

- No database connection, Prisma client, or SQL execution
- No authentication, authorization, OIDC tokens, or tenant context
- No readiness endpoint (`/health/ready`) or external dependency checks
- No procurement domain logic (orders, requisitions, approval flows, catalogs)
- No message queue consumers or publishers
