import { AuthenticatedPrincipal } from "./authenticated-principal.js";

describe("AuthenticatedPrincipal", () => {
  it("creates principal with normalized fields and optional profile values", () => {
    const principal = new AuthenticatedPrincipal({
      authIssuer: "https://auth.example.com",
      authSubject: "sub-12345",
      email: "user@example.com",
      displayName: "Alice User",
      preferredUsername: "alice",
    });

    expect(principal.authIssuer).toBe("https://auth.example.com");
    expect(principal.authSubject).toBe("sub-12345");
    expect(principal.email).toBe("user@example.com");
    expect(principal.emailVerified).toBe(false);
    expect(principal.displayName).toBe("Alice User");
    expect(principal.preferredUsername).toBe("alice");
  });

  it("handles emailVerified true and false explicitly", () => {
    const p1 = new AuthenticatedPrincipal({
      authIssuer: "https://auth.example.com",
      authSubject: "sub-12345",
      email: "user@example.com",
      emailVerified: true,
    });
    expect(p1.emailVerified).toBe(true);

    const p2 = new AuthenticatedPrincipal({
      authIssuer: "https://auth.example.com",
      authSubject: "sub-12345",
      email: "user@example.com",
      emailVerified: false,
    });
    expect(p2.emailVerified).toBe(false);
  });

  it("handles null/undefined optional fields", () => {
    const principal = new AuthenticatedPrincipal({
      authIssuer: "https://auth.example.com",
      authSubject: "sub-12345",
    });

    expect(principal.email).toBeNull();
    expect(principal.emailVerified).toBe(false);
    expect(principal.displayName).toBeNull();
    expect(principal.preferredUsername).toBeNull();
  });

  it("rejects empty authIssuer", () => {
    expect(
      () =>
        new AuthenticatedPrincipal({
          authIssuer: "",
          authSubject: "sub-123",
        }),
    ).toThrow("authIssuer must be non-empty");

    expect(
      () =>
        new AuthenticatedPrincipal({
          authIssuer: "   ",
          authSubject: "sub-123",
        }),
    ).toThrow("authIssuer must be non-empty");
  });

  it("rejects empty authSubject", () => {
    expect(
      () =>
        new AuthenticatedPrincipal({
          authIssuer: "https://auth.example.com",
          authSubject: "",
        }),
    ).toThrow("authSubject must be non-empty");

    expect(
      () =>
        new AuthenticatedPrincipal({
          authIssuer: "https://auth.example.com",
          authSubject: "   ",
        }),
    ).toThrow("authSubject must be non-empty");
  });
});
