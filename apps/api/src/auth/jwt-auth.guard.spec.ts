import { UnauthorizedException } from "@nestjs/common";
import { JwtAuthenticationGuard } from "./jwt-auth.guard.js";
import { AuthenticatedPrincipal } from "./authenticated-principal.js";

describe("JwtAuthenticationGuard", () => {
  let guard: JwtAuthenticationGuard;

  beforeEach(() => {
    guard = new JwtAuthenticationGuard();
  });

  it("returns verified user without error", () => {
    const mockPrincipal = new AuthenticatedPrincipal({
      authIssuer: "https://auth.example.com",
      authSubject: "sub-123",
    });

    const result = guard.handleRequest(null, mockPrincipal);
    expect(result).toBe(mockPrincipal);
  });

  it("throws sanitized UnauthorizedException when err is present", () => {
    const action = (): unknown =>
      guard.handleRequest(new Error("JWKS key fetch failed with HTTP 500"), null);

    expect(action).toThrow(UnauthorizedException);
    expect(action).toThrow("Authentication token is missing, invalid, or expired");
    expect(action).not.toThrow("JWKS key fetch");
  });

  it("throws sanitized UnauthorizedException when user is missing", () => {
    const action = (): unknown => guard.handleRequest(null, null);
    expect(action).toThrow(UnauthorizedException);
    expect(action).toThrow("Authentication token is missing, invalid, or expired");
  });
});
