// ==============================================================================
// IdempotencyKeyConflictError
// Framework-free domain error thrown when an idempotency key has already been
// used for a request with a different fingerprint.
// ==============================================================================

export class IdempotencyKeyConflictError extends Error {
  public readonly idempotencyKey: string;

  constructor(idempotencyKey: string) {
    super("Idempotency key was already used for a different request.");
    this.name = "IdempotencyKeyConflictError";
    this.idempotencyKey = idempotencyKey;
    Object.setPrototypeOf(this, IdempotencyKeyConflictError.prototype);
  }
}
