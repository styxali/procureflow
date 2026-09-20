// ==============================================================================
// InvitationToken Helper
// Generates opaque, cryptographically random 256-bit Base64URL invitation secrets
// and computes their deterministic SHA-256 digests.
//
// Invariants:
// - Plaintext token: 32 random bytes -> 43 Base64URL chars, never stored in DB
// - Token hash: SHA-256 digest -> 64 lowercase hex chars, stored in DB
// - Lifetime: 7 days
// ==============================================================================

import { randomBytes, createHash } from "node:crypto";

export const INVITATION_TOKEN_LENGTH = 43;
export const INVITATION_HASH_LENGTH = 64;
export const INVITATION_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

const BASE64URL_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export interface GeneratedInvitationToken {
  readonly token: string;
  readonly tokenHash: string;
  readonly expiresAt: Date;
}

export function generateInvitationToken(now: Date = new Date()): GeneratedInvitationToken {
  // 32 bytes = 256 bits of high-entropy cryptographic randomness
  const buffer = randomBytes(32);
  const token = buffer.toString("base64url");
  const tokenHash = hashInvitationToken(token);
  const expiresAt = new Date(now.getTime() + INVITATION_LIFETIME_MS);

  return {
    token,
    tokenHash,
    expiresAt,
  };
}

export function hashInvitationToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function isValidInvitationToken(token: string): boolean {
  return (
    typeof token === "string" &&
    token.length === INVITATION_TOKEN_LENGTH &&
    BASE64URL_PATTERN.test(token)
  );
}
