// ==============================================================================
// Request Fingerprint Unit Tests
// ==============================================================================

import {
  computeRequestFingerprint,
  computeUpdateRequestFingerprint,
  computeKeyHash,
} from "./request-fingerprint.js";

describe("computeRequestFingerprint", () => {
  it("produces a 64-character hex string (SHA-256)", () => {
    const fingerprint = computeRequestFingerprint({
      organizationId: "0191eb5a-3c22-7901-8fb5-03716d654321",
      code: "acme-industrial",
      name: "ACME Industrial",
    });

    expect(fingerprint).toHaveLength(64);
    expect(fingerprint).toMatch(/^[0-9a-f]{64}$/);
  });

  it("is deterministic for identical inputs", () => {
    const input = {
      organizationId: "0191eb5a-3c22-7901-8fb5-03716d654321",
      code: "acme-industrial",
      name: "ACME Industrial",
    };

    expect(computeRequestFingerprint(input)).toBe(computeRequestFingerprint(input));
  });

  it("is independent of input property order", () => {
    const a = computeRequestFingerprint({
      organizationId: "org-1",
      code: "code-1",
      name: "Name 1",
    });

    const b = computeRequestFingerprint({
      name: "Name 1",
      code: "code-1",
      organizationId: "org-1",
    });

    expect(a).toBe(b);
  });

  it("produces different fingerprints for different codes", () => {
    const base = { organizationId: "org-1", name: "Name" };
    const a = computeRequestFingerprint({ ...base, code: "alpha" });
    const b = computeRequestFingerprint({ ...base, code: "beta" });

    expect(a).not.toBe(b);
  });

  it("produces different fingerprints for different names", () => {
    const base = { organizationId: "org-1", code: "code-1" };
    const a = computeRequestFingerprint({ ...base, name: "Alpha Corp" });
    const b = computeRequestFingerprint({ ...base, name: "Beta Corp" });

    expect(a).not.toBe(b);
  });

  it("produces different fingerprints for different organization IDs", () => {
    const base = { code: "code-1", name: "Name" };
    const a = computeRequestFingerprint({ ...base, organizationId: "org-1" });
    const b = computeRequestFingerprint({ ...base, organizationId: "org-2" });

    expect(a).not.toBe(b);
  });
});

describe("computeKeyHash", () => {
  it("produces a 64-character hex string (SHA-256)", () => {
    const hash = computeKeyHash("550e8400-e29b-41d4-a716-446655440000");

    expect(hash).toHaveLength(64);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("is deterministic", () => {
    const key = "550e8400-e29b-41d4-a716-446655440000";
    expect(computeKeyHash(key)).toBe(computeKeyHash(key));
  });

  it("produces different hashes for different keys", () => {
    const a = computeKeyHash("550e8400-e29b-41d4-a716-446655440000");
    const b = computeKeyHash("660e8400-e29b-41d4-a716-446655440001");

    expect(a).not.toBe(b);
  });
});

describe("computeUpdateRequestFingerprint", () => {
  const base = {
    operation: "supplier.update.v1",
    organizationId: "0191eb5a-3c22-7901-8fb5-03716d654321",
    supplierId: "0191eb5a-3c22-7901-8fb5-03716d654322",
    expectedVersion: 1,
    patch: {
      hasCode: false,
      hasName: true,
      name: "ACME Updated",
    },
  } as const;

  it("is deterministic for identical inputs", () => {
    expect(computeUpdateRequestFingerprint(base)).toBe(computeUpdateRequestFingerprint(base));
  });

  it("changes when expectedVersion changes", () => {
    const v1 = computeUpdateRequestFingerprint(base);
    const v2 = computeUpdateRequestFingerprint({
      ...base,
      expectedVersion: 2,
    });

    expect(v1).not.toBe(v2);
  });

  it("changes when supplierId changes", () => {
    const a = computeUpdateRequestFingerprint(base);
    const b = computeUpdateRequestFingerprint({
      ...base,
      supplierId: "0191eb5a-3c22-7901-8fb5-03716d654333",
    });

    expect(a).not.toBe(b);
  });

  it("changes when patch changes", () => {
    const a = computeUpdateRequestFingerprint(base);
    const b = computeUpdateRequestFingerprint({
      ...base,
      patch: {
        hasCode: false,
        hasName: true,
        name: "Different Name",
      },
    });

    expect(a).not.toBe(b);
  });

  it("distinguishes omitted field vs explicitly supplied field", () => {
    const omittedCode = computeUpdateRequestFingerprint({
      ...base,
      patch: {
        hasCode: false,
        hasName: true,
        name: "ACME Updated",
      },
    });

    const suppliedCode = computeUpdateRequestFingerprint({
      ...base,
      patch: {
        hasCode: true,
        code: "acme-updated",
        hasName: true,
        name: "ACME Updated",
      },
    });

    expect(omittedCode).not.toBe(suppliedCode);
  });
});
