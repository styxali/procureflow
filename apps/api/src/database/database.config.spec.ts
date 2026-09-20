import {
  DatabaseConfigError,
  validateDatabaseUrl,
  resolveDatabaseConfig,
  readRequiredDatabaseConfig,
} from "./database.config.js";

describe("Database Configuration Runtime Validation", () => {
  describe("validateDatabaseUrl", () => {
    it("rejects undefined or empty values without throwing", () => {
      expect(validateDatabaseUrl(undefined)).toEqual({
        isValid: false,
        error: "DATABASE_URL is not set or empty",
      });
      expect(validateDatabaseUrl("")).toEqual({
        isValid: false,
        error: "DATABASE_URL is not set or empty",
      });
      expect(validateDatabaseUrl("   ")).toEqual({
        isValid: false,
        error: "DATABASE_URL is not set or empty",
      });
    });

    it("rejects non-postgres protocols", () => {
      const result = validateDatabaseUrl("http://localhost:5432/db");
      expect(result.isValid).toBe(false);
      expect(result.error).toContain("protocol must be postgresql: or postgres:");
    });

    it("rejects malformed URLs without leaking sensitive inputs", () => {
      const result = validateDatabaseUrl(":::invalid-url-string:::");
      expect(result.isValid).toBe(false);
      expect(result.error).toBe("DATABASE_URL is not a valid URL");
    });

    it("accepts valid postgresql:// and postgres:// connection URLs", () => {
      expect(
        validateDatabaseUrl("postgresql://procureflow_app:secret@127.0.0.1:64320/procureflow")
          .isValid,
      ).toBe(true);
      expect(
        validateDatabaseUrl("postgres://procureflow_app:secret@127.0.0.1:64320/procureflow")
          .isValid,
      ).toBe(true);
    });
  });

  describe("resolveDatabaseConfig", () => {
    it("returns null when DATABASE_URL is missing or empty in environment", () => {
      expect(resolveDatabaseConfig({})).toBeNull();
      expect(resolveDatabaseConfig({ DATABASE_URL: "" })).toBeNull();
    });

    it("returns null when DATABASE_URL is invalid", () => {
      expect(resolveDatabaseConfig({ DATABASE_URL: "invalid://url" })).toBeNull();
    });

    it("returns config object with databaseUrl when valid", () => {
      const validUrl = "postgresql://procureflow_app:secret@127.0.0.1:64320/procureflow";
      const config = resolveDatabaseConfig({ DATABASE_URL: validUrl });
      expect(config).toEqual({ databaseUrl: validUrl });
    });
  });

  describe("readRequiredDatabaseConfig", () => {
    it("throws DatabaseConfigError when DATABASE_URL is missing", () => {
      expect(() => readRequiredDatabaseConfig({})).toThrow(DatabaseConfigError);
      expect(() => readRequiredDatabaseConfig({})).toThrow("DATABASE_URL is not set or empty");
    });

    it("throws DatabaseConfigError when DATABASE_URL is invalid format without leaking secret", () => {
      const secretUrl = "http://my_super_secret_user:my_super_secret_pass@127.0.0.1:5432/db";
      let errorThrown: Error | null = null;
      try {
        readRequiredDatabaseConfig({ DATABASE_URL: secretUrl });
      } catch (err) {
        errorThrown = err as Error;
      }
      expect(errorThrown).toBeInstanceOf(DatabaseConfigError);
      expect(errorThrown?.message).not.toContain("my_super_secret_pass");
      expect(errorThrown?.message).not.toContain("my_super_secret_user");
    });

    it("returns valid config when DATABASE_URL is present and valid", () => {
      const validUrl = "postgresql://procureflow_app:secret@127.0.0.1:64320/procureflow";
      const config = readRequiredDatabaseConfig({ DATABASE_URL: validUrl });
      expect(config.databaseUrl).toBe(validUrl);
    });
  });
});
