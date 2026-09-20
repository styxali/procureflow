// ==============================================================================
// Supplier Cursor Codec
// Encodes and decodes opaque Base64URL JSON pagination cursors for Supplier listing.
// Binds each cursor to an organizationId and enforces strict structural validation.
// ==============================================================================

import { InvalidSupplierCursorError } from "../domain/invalid-supplier-cursor.error.js";

export interface SupplierCursorPayload {
  readonly version: 1;
  readonly organizationId: string;
  readonly code: string;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SUPPLIER_CODE_REGEX = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const BASE64URL_REGEX = /^[A-Za-z0-9_-]+$/;

/**
 * Encodes a SupplierCursorPayload into an opaque Base64URL string.
 */
export function encodeSupplierCursor(payload: SupplierCursorPayload): string {
  const json = JSON.stringify({
    version: payload.version,
    organizationId: payload.organizationId,
    code: payload.code,
  });

  return Buffer.from(json, "utf-8").toString("base64url");
}

/**
 * Decodes and strictly validates an opaque Base64URL supplier cursor against
 * the expected organization context.
 * Throws InvalidSupplierCursorError if the cursor is structurally malformed,
 * invalid JSON, has unexpected or missing fields, invalid UUID/code, or belongs
 * to a different organization.
 */
export function decodeSupplierCursor(
  rawCursor: string,
  expectedOrganizationId: string,
): SupplierCursorPayload {
  if (
    typeof rawCursor !== "string" ||
    rawCursor.trim().length === 0 ||
    !BASE64URL_REGEX.test(rawCursor)
  ) {
    throw new InvalidSupplierCursorError();
  }

  const jsonStr = Buffer.from(rawCursor, "base64url").toString("utf-8");

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonStr);
  } catch {
    throw new InvalidSupplierCursorError();
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new InvalidSupplierCursorError();
  }

  const obj = parsed as Record<string, unknown>;
  const keys = Object.keys(obj);

  // Strict shape: exactly 3 fields: version, organizationId, code
  if (keys.length !== 3 || !("version" in obj) || !("organizationId" in obj) || !("code" in obj)) {
    throw new InvalidSupplierCursorError();
  }

  if (obj["version"] !== 1) {
    throw new InvalidSupplierCursorError();
  }

  if (typeof obj["organizationId"] !== "string" || !UUID_REGEX.test(obj["organizationId"])) {
    throw new InvalidSupplierCursorError();
  }

  // Cross-organization cursor must be rejected BEFORE repository listing
  if (obj["organizationId"] !== expectedOrganizationId) {
    throw new InvalidSupplierCursorError();
  }

  const code = obj["code"];
  if (
    typeof code !== "string" ||
    code.length < 2 ||
    code.length > 63 ||
    !SUPPLIER_CODE_REGEX.test(code)
  ) {
    throw new InvalidSupplierCursorError();
  }

  return {
    version: 1,
    organizationId: obj["organizationId"],
    code,
  };
}
