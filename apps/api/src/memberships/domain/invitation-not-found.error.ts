// ==============================================================================
// InvitationNotFoundError
// Thrown when an invitation does not exist, has expired, was revoked, was already
// accepted, or when the accepting user's email does not match.
// This uniform error prevents enumeration of token existence or invitation state.
// ==============================================================================

export class InvitationNotFoundError extends Error {
  constructor(message = "Organization invitation not found.") {
    super(message);
    this.name = "InvitationNotFoundError";
    Object.setPrototypeOf(this, new.target.prototype);
  }
}
