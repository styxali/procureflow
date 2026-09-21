// ==============================================================================
// Request Fingerprint
// Computes a deterministic SHA-256 fingerprint from normalized business input.
// Used to detect payload mismatches against reused idempotency keys.
// ==============================================================================

import { createHash } from "node:crypto";

/**
 * Computes a SHA-256 hex digest from the normalized supplier creation input.
 * Uses alphabetically sorted JSON keys for deterministic serialization.
 * Input must be the validated, trimmed business data actually persisted —
 * not raw pre-normalization DTO data.
 */
export function computeRequestFingerprint(data: {
  readonly organizationId: string;
  readonly code: string;
  readonly name: string;
}): string {
  const normalized = JSON.stringify({
    code: data.code,
    name: data.name,
    organizationId: data.organizationId,
  });
  return createHash("sha256").update(normalized).digest("hex");
}

/**
 * Computes a SHA-256 hex digest of an idempotency key.
 */
export function computeKeyHash(idempotencyKey: string): string {
  return createHash("sha256").update(idempotencyKey).digest("hex");
}
