import { Test, TestingModule } from "@nestjs/testing";
import { AuthModule } from "./auth.module.js";
import { OIDC_CONFIGURATION } from "./auth.tokens.js";
import { JwtStrategy } from "./jwt.strategy.js";
import { JwtAuthenticationGuard } from "./jwt-auth.guard.js";
import { type ApiOidcConfig } from "./auth.config.js";

describe("AuthModule", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env["NODE_ENV"];
    delete process.env["OIDC_ISSUER"];
    delete process.env["OIDC_AUDIENCE"];
    delete process.env["OIDC_JWKS_URL"];
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it("compiles with default configuration providers", async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      imports: [AuthModule],
    }).compile();

    const oidcConfig = moduleRef.get<ApiOidcConfig>(OIDC_CONFIGURATION);
    const jwtStrategy = moduleRef.get(JwtStrategy);
    const guard = moduleRef.get(JwtAuthenticationGuard);

    expect(oidcConfig).toBeDefined();
    expect(oidcConfig.issuer).toBe("http://localhost:8080/realms/procureflow");
    expect(jwtStrategy).toBeDefined();
    expect(guard).toBeDefined();
  });

  it("compiles with register() and explicit config override", async () => {
    const override: ApiOidcConfig = {
      issuer: "https://auth.custom.com",
      audience: "custom-audience",
      jwksUrl: "https://auth.custom.com/.well-known/jwks.json",
    };

    const moduleRef: TestingModule = await Test.createTestingModule({
      imports: [AuthModule.register(override)],
    }).compile();

    const oidcConfig = moduleRef.get<ApiOidcConfig>(OIDC_CONFIGURATION);
    expect(oidcConfig).toEqual(override);
  });

  it("compiles with register() without config override (falls back to readRequiredOidcConfig)", async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      imports: [AuthModule.register()],
    }).compile();

    const oidcConfig = moduleRef.get<ApiOidcConfig>(OIDC_CONFIGURATION);
    expect(oidcConfig.issuer).toBe("http://localhost:8080/realms/procureflow");
  });
});
