# @procureflow/config

Environment configuration, safe variable resolution, and typed configuration primitives for ProcureFlow.

## Responsibilities

- Read and validate required environment variables with fail-closed semantics.
- Safe error handling via `MissingEnvironmentVariableError` that never exposes secret or sensitive environment values.
- Support explicit dictionary injection (`Record<string, string | undefined>`) for deterministic unit testing without mutating `process.env`.

## Usage

```typescript
import {
  readRequiredEnvironmentVariable,
  MissingEnvironmentVariableError,
} from "@procureflow/config";

// Read from system process.env (default fallback)
const host = readRequiredEnvironmentVariable("HOST");

// Explicit dictionary injection for isolated testing
const port = readRequiredEnvironmentVariable("PORT", { PORT: "3000" });

// Safe error handling on missing or blank variables
try {
  const secretKey = readRequiredEnvironmentVariable("API_KEY", {});
} catch (error) {
  if (error instanceof MissingEnvironmentVariableError) {
    // error.message: 'Required environment variable "API_KEY" is not set or empty'
    // Safe for logs: only the variable name is reported, never values
    console.error(`Configuration missing: ${error.variableName}`);
  }
}
```

## Current Scope

`@procureflow/config` is intentionally bounded to core environment resolution primitives. It does not contain complex schema validation, database connection strings, remote secrets management, or cloud SDK configurations.
