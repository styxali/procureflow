import {
  validateOidcConfig,
  readRequiredOidcConfig,
  resolveOidcConfig,
  OidcConfigError,
} from "./auth.config.js";

describe("OIDC Configuration", () => {
  const validDevEnv = {
    OIDC_ISSUER: "http://localhost:8080/realms/procureflow",
    OIDC_AUDIENCE: "procureflow-api",
    OIDC_JWKS_URL: "http://localhost:8080/realms/procureflow/protocol/openid-connect/certs",
  };

  it("validates and reads valid configuration", () => {
    const res = validateOidcConfig(validDevEnv);
    expect(res.isValid).toBe(true);

    const config = readRequiredOidcConfig(validDevEnv);
    expect(config.issuer).toBe("http://localhost:8080/realms/procureflow");
    expect(config.audience).toBe("procureflow-api");
    expect(config.jwksUrl).toBe(
      "http://localhost:8080/realms/procureflow/protocol/openid-connect/certs",
    );
  });

  it("resolves default config in non-production when variables are omitted", () => {
    const config = resolveOidcConfig({ NODE_ENV: "development" });
    expect(config).not.toBeNull();
    expect(config?.issuer).toContain("8080");
    expect(config?.audience).toBe("procureflow-api");
  });

  it("rejects non-http/https issuer URL", () => {
    const env = {
      ...validDevEnv,
      OIDC_ISSUER: "ftp://localhost:8080/realms/procureflow",
    };
    const res = validateOidcConfig(env);
    expect(res.isValid).toBe(false);
    expect(res.error).toContain("OIDC_ISSUER protocol must be http: or https:");
    expect(() => readRequiredOidcConfig(env)).toThrow(OidcConfigError);
  });

  it("rejects invalid jwks URL", () => {
    const env = {
      ...validDevEnv,
      OIDC_JWKS_URL: "not a valid url",
    };
    const res = validateOidcConfig(env);
    expect(res.isValid).toBe(false);
    expect(res.error).toContain("OIDC_JWKS_URL is not a valid URL");
  });

  it("rejects empty audience", () => {
    const env = {
      ...validDevEnv,
      OIDC_AUDIENCE: "   ",
    };
    const res = validateOidcConfig(env);
    expect(res.isValid).toBe(false);
    expect(res.error).toContain("OIDC_AUDIENCE is not set or empty");
  });

  it("requires explicit configuration in production", () => {
    const env = { NODE_ENV: "production" };
    const res = validateOidcConfig(env);
    expect(res.isValid).toBe(false);
    expect(() => readRequiredOidcConfig(env)).toThrow(OidcConfigError);
    expect(resolveOidcConfig(env)).toBeNull();
  });
});
