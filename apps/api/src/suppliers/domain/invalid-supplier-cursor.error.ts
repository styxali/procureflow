// ==============================================================================
// InvalidSupplierCursorError
// Thrown when an opaque pagination cursor is structurally or semantically invalid.
// ==============================================================================

export class InvalidSupplierCursorError extends Error {
  constructor(message = "Invalid supplier cursor.") {
    super(message);
    this.name = "InvalidSupplierCursorError";
    Object.setPrototypeOf(this, InvalidSupplierCursorError.prototype);
  }
}
