import {
  DEFAULT_DEV_DATABASE_URL,
  DEFAULT_DEV_DIRECT_DATABASE_URL,
  DEFAULT_POOL_CONFIG,
  getDatabaseConfigFromEnv,
  redactDatabaseUrl,
} from "./config.js";

describe("Database Configuration & Redaction", () => {
  describe("redactDatabaseUrl", () => {
    it("redacts passwords in standard postgresql URLs", () => {
      const url = "postgresql://procureflow_app:secret_pass_123@127.0.0.1:64320/procureflow";
      const redacted = redactDatabaseUrl(url);

      expect(redacted).not.toContain("secret_pass_123");
      expect(redacted).toContain("REDACTED");
      expect(redacted).toBe("postgresql://procureflow_app:REDACTED@127.0.0.1:64320/procureflow");
    });

    it("handles URLs without passwords cleanly", () => {
      const url = "postgresql://localhost:5432/procureflow";
      const redacted = redactDatabaseUrl(url);

      expect(redacted).toBe("postgresql://localhost:5432/procureflow");
    });

    it("handles empty or invalid strings gracefully without crashing", () => {
      expect(redactDatabaseUrl("")).toBe("[EMPTY_OR_INVALID_URL]");
      // @ts-expect-error testing invalid type input
      expect(redactDatabaseUrl(null)).toBe("[EMPTY_OR_INVALID_URL]");
      // @ts-expect-error testing non-string type input
      expect(redactDatabaseUrl(12345)).toBe("[EMPTY_OR_INVALID_URL]");
    });

    it("falls back to regex redaction when URL parsing throws", () => {
      const malformedUrlWithPass = "https://:secretpassword@";
      const result = redactDatabaseUrl(malformedUrlWithPass);
      expect(result).toBe("https://:REDACTED@");
    });
  });

  describe("getDatabaseConfigFromEnv", () => {
    it("returns default values when environment is empty", () => {
      const config = getDatabaseConfigFromEnv({});

      expect(config.databaseUrl).toBe(DEFAULT_DEV_DATABASE_URL);
      expect(config.directDatabaseUrl).toBe(DEFAULT_DEV_DIRECT_DATABASE_URL);
      expect(config.pool).toEqual(DEFAULT_POOL_CONFIG);
    });

    it("resolves custom environment variables correctly", () => {
      const customEnv = {
        DATABASE_URL: "postgresql://custom_app:pass@custom-host:6432/custom_db",
        DIRECT_DATABASE_URL: "postgresql://custom_migrator:pass@custom-host:5432/custom_db",
        DATABASE_POOL_MAX: "25",
        DATABASE_POOL_MIN: "5",
        DATABASE_POOL_CONNECTION_TIMEOUT_MS: "5000",
        DATABASE_POOL_IDLE_TIMEOUT_MS: "20000",
        DATABASE_POOL_MAX_LIFETIME_SECONDS: "600",
      };

      const config = getDatabaseConfigFromEnv(customEnv);

      expect(config.databaseUrl).toBe(customEnv.DATABASE_URL);
      expect(config.directDatabaseUrl).toBe(customEnv.DIRECT_DATABASE_URL);
      expect(config.pool.max).toBe(25);
      expect(config.pool.min).toBe(5);
      expect(config.pool.connectionTimeoutMillis).toBe(5000);
      expect(config.pool.idleTimeoutMillis).toBe(20000);
      expect(config.pool.maxLifetimeSeconds).toBe(600);
    });
  });
});
