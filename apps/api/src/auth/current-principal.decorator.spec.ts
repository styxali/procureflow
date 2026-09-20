import { UnauthorizedException, type ExecutionContext } from "@nestjs/common";
import { extractCurrentPrincipal } from "./current-principal.decorator.js";
import { AuthenticatedPrincipal } from "./authenticated-principal.js";

describe("CurrentPrincipal decorator", () => {
  it("extracts AuthenticatedPrincipal from request.user", () => {
    const mockPrincipal = new AuthenticatedPrincipal({
      authIssuer: "https://auth.example.com",
      authSubject: "sub-123",
    });

    const mockContext = {
      switchToHttp: () => ({
        getRequest: () => ({ user: mockPrincipal }),
      }),
    } as unknown as ExecutionContext;

    const result = extractCurrentPrincipal(null, mockContext);
    expect(result).toBe(mockPrincipal);
  });

  it("throws UnauthorizedException if request.user is missing", () => {
    const mockContext = {
      switchToHttp: () => ({
        getRequest: () => ({}),
      }),
    } as unknown as ExecutionContext;

    expect(() => extractCurrentPrincipal(null, mockContext)).toThrow(UnauthorizedException);
  });

  it("throws UnauthorizedException if request.user is not an AuthenticatedPrincipal instance", () => {
    const mockContext = {
      switchToHttp: () => ({
        getRequest: () => ({ user: { some: "plain object" } }),
      }),
    } as unknown as ExecutionContext;

    expect(() => extractCurrentPrincipal(null, mockContext)).toThrow(UnauthorizedException);
  });
});
