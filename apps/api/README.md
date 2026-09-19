# @procureflow/api

HTTP API service for ProcureFlow built with NestJS and Express.

## Responsibilities

- Expose HTTP service endpoints
- Process lifecycle management (graceful startup, shutdown hooks, SIGTERM handling)
- Liveness probe (`GET /health/live`) without external service dependencies
