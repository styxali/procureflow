// ==============================================================================
// IdempotencyKeyConflictError Unit Tests
// ==============================================================================

import { IdempotencyKeyConflictError } from "./idempotency-key-conflict.error.js";

describe("IdempotencyKeyConflictError", () => {
  it("constructs with the correct message and properties", () => {
    const error = new IdempotencyKeyConflictError("550e8400-e29b-41d4-a716-446655440000");

    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(IdempotencyKeyConflictError);
    expect(error.name).toBe("IdempotencyKeyConflictError");
    expect(error.message).toBe("Idempotency key was already used for a different request.");
    expect(error.idempotencyKey).toBe("550e8400-e29b-41d4-a716-446655440000");
  });

  it("maintains correct prototype chain", () => {
    const error = new IdempotencyKeyConflictError("test-key");

    expect(error instanceof IdempotencyKeyConflictError).toBe(true);
    expect(error instanceof Error).toBe(true);
  });
});
