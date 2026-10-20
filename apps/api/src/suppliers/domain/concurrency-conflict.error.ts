// ==============================================================================
// ConcurrencyConflictError
// Thrown when an optimistic concurrency update fails because the expected
// version no longer matches the current supplier version in the database.
// ==============================================================================

export class ConcurrencyConflictError extends Error {
  readonly supplierId: string;
  readonly expectedVersion: number;

  constructor(supplierId: string, expectedVersion: number) {
    super(
      `Optimistic concurrency conflict on supplier '${supplierId}' at expected version ${expectedVersion}`,
    );
    this.name = "ConcurrencyConflictError";
    this.supplierId = supplierId;
    this.expectedVersion = expectedVersion;
    Object.setPrototypeOf(this, ConcurrencyConflictError.prototype);
  }
}
