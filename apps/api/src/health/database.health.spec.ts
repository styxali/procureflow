import { HealthCheckError } from "@nestjs/terminus";
import { DatabaseService } from "../database/database.service.js";
import { DatabaseHealthIndicator } from "./database.health.js";

describe("DatabaseHealthIndicator", () => {
  let mockDatabaseService: jest.Mocked<Partial<DatabaseService>>;
  let indicator: DatabaseHealthIndicator;

  beforeEach(() => {
    mockDatabaseService = {
      ping: jest.fn().mockResolvedValue(undefined),
    };
    indicator = new DatabaseHealthIndicator(mockDatabaseService as unknown as DatabaseService);
  });

  it("returns status up when database ping succeeds", async () => {
    const result = await indicator.isHealthy("database");
    expect(mockDatabaseService.ping).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      database: {
        status: "up",
      },
    });
  });

  it("throws HealthCheckError with status down and safe message when ping fails", async () => {
    const sensitiveError = new Error(
      "FATAL: password authentication failed for user procureflow_app with secret password",
    );
    (mockDatabaseService.ping as jest.Mock).mockRejectedValueOnce(sensitiveError);

    let thrownError: unknown;
    try {
      await indicator.isHealthy("database");
    } catch (err) {
      thrownError = err;
    }

    expect(thrownError).toBeInstanceOf(HealthCheckError);
    const healthError = thrownError as HealthCheckError;
    expect(healthError.message).toBe("Database health check failed");

    // Verify response data sanitization (no raw error, password, or SQL leakage)
    const causes = healthError.causes as Record<string, unknown>;
    expect(causes).toEqual({
      database: {
        status: "down",
        message: "Database ping failed",
      },
    });

    const errorJson = JSON.stringify(healthError);
    expect(errorJson).not.toContain("password authentication failed");
    expect(errorJson).not.toContain("secret password");
    expect(errorJson).not.toContain("procureflow_app");
  });

  it("supports custom indicator keys", async () => {
    const result = await indicator.isHealthy("postgres_primary");
    expect(result).toEqual({
      postgres_primary: {
        status: "up",
      },
    });
  });
});
