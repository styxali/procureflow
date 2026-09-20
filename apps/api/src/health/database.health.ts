// ==============================================================================
// DatabaseHealthIndicator
// Bridges NestJS Terminus health indicator with DatabaseService ping.
// Ensures strict credential and error message redaction on failure.
// ==============================================================================

import { Injectable } from "@nestjs/common";
import { HealthCheckError, HealthIndicator, HealthIndicatorResult } from "@nestjs/terminus";
import { DatabaseService } from "../database/database.service.js";

@Injectable()
export class DatabaseHealthIndicator extends HealthIndicator {
  constructor(private readonly databaseService: DatabaseService) {
    super();
  }

  /**
   * Pings PostgreSQL and returns an up/down indicator status.
   * Throws HealthCheckError with sanitized details on any failure.
   */
  async isHealthy(key: string = "database"): Promise<HealthIndicatorResult> {
    try {
      await this.databaseService.ping();
      return this.getStatus(key, true);
    } catch {
      // Strictly sanitized failure payload: never exposes credentials, hostname, port, SQL, or driver errors
      throw new HealthCheckError(
        "Database health check failed",
        this.getStatus(key, false, { message: "Database ping failed" }),
      );
    }
  }
}
