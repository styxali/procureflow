// ==============================================================================
// InvitationConflictError
// Thrown when an active, non-expired, unrevoked invitation already exists
// for the given email within the organization.
// ==============================================================================

export class InvitationConflictError extends Error {
  constructor(public readonly email: string) {
    super(`Active invitation already exists for email: ${email}`);
    this.name = "InvitationConflictError";
    Object.setPrototypeOf(this, new.target.prototype);
  }
}
