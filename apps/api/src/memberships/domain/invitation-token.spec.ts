import {
  generateInvitationToken,
  hashInvitationToken,
  isValidInvitationToken,
  INVITATION_TOKEN_LENGTH,
  INVITATION_HASH_LENGTH,
  INVITATION_LIFETIME_MS,
} from "./invitation-token.js";

describe("InvitationToken", () => {
  describe("generateInvitationToken", () => {
    it("generates a 43-character Base64URL token, 64-character hex hash, and 7-day expiration", () => {
      const baseTime = new Date("2026-09-20T12:00:00.000Z");
      const generated = generateInvitationToken(baseTime);

      expect(generated.token).toHaveLength(INVITATION_TOKEN_LENGTH);
      expect(generated.tokenHash).toHaveLength(INVITATION_HASH_LENGTH);
      expect(generated.token).not.toBe(generated.tokenHash);
      expect(isValidInvitationToken(generated.token)).toBe(true);

      // Verify expiration is exactly 7 days
      expect(generated.expiresAt.getTime()).toBe(baseTime.getTime() + INVITATION_LIFETIME_MS);

      // Verify token hash is deterministic SHA-256
      const recomputedHash = hashInvitationToken(generated.token);
      expect(generated.tokenHash).toBe(recomputedHash);
    });

    it("uses current time when no base date provided", () => {
      const before = Date.now();
      const generated = generateInvitationToken();
      const after = Date.now();

      expect(generated.expiresAt.getTime()).toBeGreaterThanOrEqual(before + INVITATION_LIFETIME_MS);
      expect(generated.expiresAt.getTime()).toBeLessThanOrEqual(after + INVITATION_LIFETIME_MS);
    });

    it("generates unique tokens with 256 bits entropy on successive invocations", () => {
      const first = generateInvitationToken();
      const second = generateInvitationToken();

      expect(first.token).not.toBe(second.token);
      expect(first.tokenHash).not.toBe(second.tokenHash);
    });
  });

  describe("hashInvitationToken", () => {
    it("computes lowercase hex SHA-256 digest of input", () => {
      const token = "abcdef123456_-";
      const hash = hashInvitationToken(token);

      expect(hash).toHaveLength(64);
      expect(hash).toMatch(/^[a-f0-9]{64}$/);
    });
  });

  describe("isValidInvitationToken", () => {
    it("returns true for valid 43-char base64url string", () => {
      const validToken = "A".repeat(43);
      expect(isValidInvitationToken(validToken)).toBe(true);
    });

    it("returns false for non-string or wrong lengths or invalid chars", () => {
      expect(isValidInvitationToken("")).toBe(false);
      expect(isValidInvitationToken("A".repeat(42))).toBe(false);
      expect(isValidInvitationToken("A".repeat(44))).toBe(false);
      expect(isValidInvitationToken("A".repeat(42) + "+")).toBe(false); // + is not base64url
      expect(isValidInvitationToken("A".repeat(42) + "/")).toBe(false); // / is not base64url
      expect(isValidInvitationToken("A".repeat(42) + "=")).toBe(false); // = is padding, not url-safe unpadded
      expect(isValidInvitationToken(null as unknown as string)).toBe(false);
      expect(isValidInvitationToken(undefined as unknown as string)).toBe(false);
    });
  });
});
