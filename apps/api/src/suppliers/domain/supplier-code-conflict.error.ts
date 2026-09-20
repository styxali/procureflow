// ==============================================================================
// SupplierCodeConflictError
// Thrown when attempting to create a supplier with a duplicate code in the organization.
// ==============================================================================

export class SupplierCodeConflictError extends Error {
  readonly code: string;

  constructor(code: string) {
    super(`Supplier code '${code}' already exists`);
    this.name = "SupplierCodeConflictError";
    this.code = code;
    Object.setPrototypeOf(this, SupplierCodeConflictError.prototype);
  }
}
