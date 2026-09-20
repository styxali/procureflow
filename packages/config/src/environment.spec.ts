import {
  readRequiredEnvironmentVariable,
  readOptionalEnvironmentVariable,
  MissingEnvironmentVariableError,
} from "./index.js";

describe("readRequiredEnvironmentVariable", () => {
  it("returns an existing non-empty value unchanged", () => {
    const env: Record<string, string | undefined> = {
      APP_PORT: "8080",
    };

    const value = readRequiredEnvironmentVariable("APP_PORT", env);

    expect(value).toBe("8080");
  });

  it("throws MissingEnvironmentVariableError when the environment variable is missing", () => {
    const env: Record<string, string | undefined> = {};

    expect(() => readRequiredEnvironmentVariable("DATABASE_URL", env)).toThrow(
      MissingEnvironmentVariableError,
    );
  });

  it("throws MissingEnvironmentVariableError when the environment variable is an empty string", () => {
    const env: Record<string, string | undefined> = {
      API_KEY: "",
    };

    expect(() => readRequiredEnvironmentVariable("API_KEY", env)).toThrow(
      MissingEnvironmentVariableError,
    );
  });

  it("throws MissingEnvironmentVariableError when the environment variable contains only whitespace", () => {
    const env: Record<string, string | undefined> = {
      CACHE_HOST: "   \t\n  ",
    };

    expect(() => readRequiredEnvironmentVariable("CACHE_HOST", env)).toThrow(
      MissingEnvironmentVariableError,
    );
  });

  it("never reads or depends on process.env when an environment dictionary is provided", () => {
    const syntheticKey = "PF_SYNTHETIC_VARIABLE_PROBE";
    const syntheticEnv: Record<string, string | undefined> = {
      [syntheticKey]: "configured-value",
    };

    expect(process.env[syntheticKey]).toBeUndefined();
    expect(readRequiredEnvironmentVariable(syntheticKey, syntheticEnv)).toBe("configured-value");
  });
});

describe("MissingEnvironmentVariableError", () => {
  it("extends Error and preserves the variableName property and name", () => {
    const error = new MissingEnvironmentVariableError("SECRET_KEY");

    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe("MissingEnvironmentVariableError");
    expect(error.variableName).toBe("SECRET_KEY");
    expect(error.message).toContain("SECRET_KEY");
  });

  it("never includes the raw or whitespace value in the error message", () => {
    const rawWhitespace = "   \t\r\n   ";
    const env: Record<string, string | undefined> = {
      API_SECRET: rawWhitespace,
    };

    let caughtError: unknown;
    try {
      readRequiredEnvironmentVariable("API_SECRET", env);
    } catch (err: unknown) {
      caughtError = err;
    }

    expect(caughtError).toBeInstanceOf(MissingEnvironmentVariableError);
    const error = caughtError as MissingEnvironmentVariableError;
    expect(error.variableName).toBe("API_SECRET");
    expect(error.message).toContain("API_SECRET");
    expect(error.message).not.toContain(rawWhitespace);
  });
});

describe("readOptionalEnvironmentVariable", () => {
  it("returns configured value when present and non-empty", () => {
    const env = { OIDC_ISSUER: "https://auth.custom.com" };
    const val = readOptionalEnvironmentVariable("OIDC_ISSUER", "https://default.com", env);
    expect(val).toBe("https://auth.custom.com");
  });

  it("returns fallback value when variable is missing", () => {
    const env = {};
    const val = readOptionalEnvironmentVariable("OIDC_ISSUER", "https://default.com", env);
    expect(val).toBe("https://default.com");
  });

  it("returns fallback value when variable is empty or whitespace", () => {
    const env = { OIDC_ISSUER: "   " };
    const val = readOptionalEnvironmentVariable("OIDC_ISSUER", "https://default.com", env);
    expect(val).toBe("https://default.com");
  });
});
