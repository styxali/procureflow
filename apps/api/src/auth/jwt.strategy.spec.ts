import { UnauthorizedException } from "@nestjs/common";
import { JwtStrategy } from "./jwt.strategy.js";
import { type ApiOidcConfig } from "./auth.config.js";
import { AuthenticatedPrincipal } from "./authenticated-principal.js";

describe("JwtStrategy", () => {
  const oidcConfig: ApiOidcConfig = {
    issuer: "https://auth.example.com/realms/procureflow",
    audience: "procureflow-api",
    jwksUrl: "https://auth.example.com/realms/procureflow/certs",
  };

  let strategy: JwtStrategy;

  beforeEach(() => {
    strategy = new JwtStrategy(oidcConfig);
  });

  const validPayload = {
    iss: "https://auth.example.com/realms/procureflow",
    sub: "user-sub-12345",
    aud: "procureflow-api",
    exp: Math.floor(Date.now() / 1000) + 3600,
    email: "alice@example.com",
    name: "Alice User",
    preferred_username: "alice",
  };

  it("validates a legitimate token payload and returns AuthenticatedPrincipal", () => {
    const principal = strategy.validate(validPayload);

    expect(principal).toBeInstanceOf(AuthenticatedPrincipal);
    expect(principal.authIssuer).toBe(validPayload.iss);
    expect(principal.authSubject).toBe(validPayload.sub);
    expect(principal.email).toBe("alice@example.com");
    expect(principal.emailVerified).toBe(false);
    expect(principal.displayName).toBe("Alice User");
    expect(principal.preferredUsername).toBe("alice");
  });

  it("handles email_verified true and false and non-boolean values", () => {
    const p1 = strategy.validate({ ...validPayload, email_verified: true });
    expect(p1.emailVerified).toBe(true);

    const p2 = strategy.validate({ ...validPayload, email_verified: false });
    expect(p2.emailVerified).toBe(false);

    const p3 = strategy.validate({ ...validPayload, email_verified: "true" });
    expect(p3.emailVerified).toBe(false);
  });

  it("accepts aud when aud is an array containing the configured audience", () => {
    const payload = {
      ...validPayload,
      aud: ["account", "procureflow-api", "other-api"],
    };

    const principal = strategy.validate(payload);
    expect(principal.authSubject).toBe("user-sub-12345");
  });

  it("rejects non-object or null payload", () => {
    expect(() => strategy.validate(null)).toThrow(UnauthorizedException);
    expect(() => strategy.validate("not an object")).toThrow(UnauthorizedException);
  });

  it("rejects mismatched issuer", () => {
    const payload = {
      ...validPayload,
      iss: "https://imposter.example.com",
    };
    expect(() => strategy.validate(payload)).toThrow(UnauthorizedException);
  });

  it("rejects missing or empty subject", () => {
    expect(() => strategy.validate({ ...validPayload, sub: "" })).toThrow(UnauthorizedException);
    expect(() => strategy.validate({ ...validPayload, sub: "   " })).toThrow(UnauthorizedException);
    expect(() => strategy.validate({ ...validPayload, sub: undefined })).toThrow(
      UnauthorizedException,
    );
  });

  it("rejects mismatched audience", () => {
    const payload = {
      ...validPayload,
      aud: "unrelated-audience",
    };
    expect(() => strategy.validate(payload)).toThrow(UnauthorizedException);
  });

  it("rejects array audience when configured audience is not present", () => {
    const payload = {
      ...validPayload,
      aud: ["account", "other-api"],
    };
    expect(() => strategy.validate(payload)).toThrow(UnauthorizedException);
  });

  it("normalizes missing or non-string optional claims to null", () => {
    const payload = {
      iss: validPayload.iss,
      sub: validPayload.sub,
      aud: validPayload.aud,
      exp: validPayload.exp,
      email: 123,
      name: true,
      preferred_username: {},
    };
    const principal = strategy.validate(payload);
    expect(principal.email).toBeNull();
    expect(principal.displayName).toBeNull();
    expect(principal.preferredUsername).toBeNull();
  });

  it("normalizes empty or whitespace-only optional claims to null", () => {
    const payload = {
      iss: validPayload.iss,
      sub: validPayload.sub,
      aud: validPayload.aud,
      exp: validPayload.exp,
      email: "   ",
      name: "",
      preferred_username: "  ",
    };
    const principal = strategy.validate(payload);
    expect(principal.email).toBeNull();
    expect(principal.displayName).toBeNull();
    expect(principal.preferredUsername).toBeNull();
  });

  it("rejects expired token", () => {
    const payload = {
      ...validPayload,
      exp: Math.floor(Date.now() / 1000) - 10,
    };
    expect(() => strategy.validate(payload)).toThrow(UnauthorizedException);
  });

  it("rejects non-number exp claim", () => {
    const payload = {
      ...validPayload,
      exp: "tomorrow",
    };
    expect(() => strategy.validate(payload)).toThrow(UnauthorizedException);
  });
});
