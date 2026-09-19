# @procureflow/config

Environment configuration, safe variable resolution, and configuration primitives for ProcureFlow.

## Responsibilities

- Read and validate required environment variables
- Safe error handling that never exposes secret or sensitive environment values
- Shared typed configuration primitives

## Usage

```typescript
import { readRequiredEnvironmentVariable, MissingEnvironmentVariableError } from "@procureflow/config";

const port = readRequiredEnvironmentVariable("PORT", process.env);
```
