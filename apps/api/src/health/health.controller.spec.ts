import { HealthCheckResult, HealthCheckService } from "@nestjs/terminus";
import { DatabaseHealthIndicator } from "./database.health.js";
import { HealthController } from "./health.controller.js";

describe("HealthController", () => {
  let controller: HealthController;
  let mockHealthCheckService: jest.Mocked<Partial<HealthCheckService>>;
  let mockDatabaseIndicator: jest.Mocked<Partial<DatabaseHealthIndicator>>;

  beforeEach(() => {
    mockHealthCheckService = {
      check: jest.fn(),
    };
    mockDatabaseIndicator = {
      isHealthy: jest.fn().mockResolvedValue({ database: { status: "up" } }),
    };

    controller = new HealthController(
      mockHealthCheckService as HealthCheckService,
      mockDatabaseIndicator as DatabaseHealthIndicator,
    );
  });

  describe("GET /health/live", () => {
    it("returns static process liveness without touching health check service", () => {
      const result = controller.getLive();
      expect(result).toEqual({
        status: "ok",
        service: "procureflow-api",
      });
      expect(mockHealthCheckService.check).not.toHaveBeenCalled();
      expect(mockDatabaseIndicator.isHealthy).not.toHaveBeenCalled();
    });
  });

  describe("GET /health/ready", () => {
    it("delegates to HealthCheckService with database indicator", async () => {
      const mockResult: HealthCheckResult = {
        status: "ok",
        info: { database: { status: "up" } },
        error: {},
        details: { database: { status: "up" } },
      };
      (mockHealthCheckService.check as jest.Mock).mockImplementationOnce(
        async (indicators: Array<() => Promise<unknown>>) => {
          for (const indicator of indicators) {
            await indicator();
          }
          return mockResult;
        },
      );

      const result = await controller.getReady();
      expect(result).toBe(mockResult);
      expect(mockHealthCheckService.check).toHaveBeenCalledTimes(1);
      expect(mockDatabaseIndicator.isHealthy).toHaveBeenCalledWith("database");
    });
  });
});
