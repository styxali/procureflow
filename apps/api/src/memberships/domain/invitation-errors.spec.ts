import { InvitationNotFoundError } from "./invitation-not-found.error.js";
import { InvitationConflictError } from "./invitation-conflict.error.js";
import { OrganizationAccessDeniedError } from "./organization-access-denied.error.js";

describe("Invitation Domain Errors", () => {
  it("InvitationNotFoundError initializes with default or custom message", () => {
    const err = new InvitationNotFoundError();
    expect(err.name).toBe("InvitationNotFoundError");
    expect(err.message).toBe("Organization invitation not found.");
    expect(err instanceof Error).toBe(true);

    const custom = new InvitationNotFoundError("Custom message");
    expect(custom.message).toBe("Custom message");
  });

  it("InvitationConflictError initializes with email and proper message", () => {
    const err = new InvitationConflictError("bob@example.test");
    expect(err.name).toBe("InvitationConflictError");
    expect(err.email).toBe("bob@example.test");
    expect(err.message).toContain("bob@example.test");
    expect(err instanceof Error).toBe(true);
  });

  it("OrganizationAccessDeniedError initializes with default or custom message", () => {
    const err = new OrganizationAccessDeniedError();
    expect(err.name).toBe("OrganizationAccessDeniedError");
    expect(err.message).toBe("Organization not found.");
    expect(err instanceof Error).toBe(true);

    const custom = new OrganizationAccessDeniedError("Custom not found");
    expect(custom.message).toBe("Custom not found");
  });
});
