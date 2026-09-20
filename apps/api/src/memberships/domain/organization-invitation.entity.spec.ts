import { OrganizationInvitation } from "./organization-invitation.entity.js";

describe("OrganizationInvitation Entity", () => {
  it("initializes properties correctly with defaults for optional values", () => {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    const entity = new OrganizationInvitation({
      id: "inv-1",
      organizationId: "org-1",
      invitedEmail: "bob@example.test",
      role: "MEMBER",
      tokenHash: "a".repeat(64),
      createdByUserId: "user-1",
      expiresAt,
      createdAt: now,
      updatedAt: now,
    });

    expect(entity.id).toBe("inv-1");
    expect(entity.organizationId).toBe("org-1");
    expect(entity.invitedEmail).toBe("bob@example.test");
    expect(entity.role).toBe("MEMBER");
    expect(entity.tokenHash).toBe("a".repeat(64));
    expect(entity.createdByUserId).toBe("user-1");
    expect(entity.acceptedByUserId).toBeNull();
    expect(entity.expiresAt).toBe(expiresAt);
    expect(entity.acceptedAt).toBeNull();
    expect(entity.revokedAt).toBeNull();
    expect(entity.createdAt).toBe(now);
    expect(entity.updatedAt).toBe(now);
  });

  it("retains optional properties when provided", () => {
    const now = new Date();
    const entity = new OrganizationInvitation({
      id: "inv-1",
      organizationId: "org-1",
      invitedEmail: "bob@example.test",
      role: "MEMBER",
      tokenHash: "a".repeat(64),
      createdByUserId: "user-1",
      acceptedByUserId: "user-2",
      expiresAt: now,
      acceptedAt: now,
      revokedAt: now,
      createdAt: now,
      updatedAt: now,
    });

    expect(entity.acceptedByUserId).toBe("user-2");
    expect(entity.acceptedAt).toBe(now);
    expect(entity.revokedAt).toBe(now);
  });
});
