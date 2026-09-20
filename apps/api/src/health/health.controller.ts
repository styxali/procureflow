// ==============================================================================
// HealthController
// Exposes process-only /health/live and database-backed /health/ready.
// ==============================================================================

import { Controller, Get, VERSION_NEUTRAL } from "@nestjs/common";
import { HealthCheck, HealthCheckResult, HealthCheckService } from "@nestjs/terminus";
import { DatabaseHealthIndicator } from "./database.health.js";

export interface HealthLiveResponse {
  readonly status: "ok";
  readonly service: "procureflow-api";
}

@Controller({ path: "health", version: VERSION_NEUTRAL })
export class HealthController {
  constructor(
    private readonly healthCheckService: HealthCheckService,
    private readonly databaseHealthIndicator: DatabaseHealthIndicator,
  ) {}

  @Get("live")
  getLive(): HealthLiveResponse {
    return {
      status: "ok",
      service: "procureflow-api",
    };
  }

  @Get("ready")
  @HealthCheck()
  async getReady(): Promise<HealthCheckResult> {
    return this.healthCheckService.check([
      () => this.databaseHealthIndicator.isHealthy("database"),
    ]);
  }
}
