import {
  encodeSupplierCursor,
  decodeSupplierCursor,
  type SupplierCursorPayload,
} from "./supplier-cursor.codec.js";
import { InvalidSupplierCursorError } from "../domain/invalid-supplier-cursor.error.js";

describe("Supplier Cursor Codec", () => {
  const validOrgId = "0191eb5a-3c22-7901-8fb5-03716d123456";
  const validPayload: SupplierCursorPayload = {
    version: 1,
    organizationId: validOrgId,
    code: "acme-industrial",
  };

  it("encodes and decodes a valid cursor round-trip", () => {
    const encoded = encodeSupplierCursor(validPayload);
    expect(typeof encoded).toBe("string");
    expect(encoded).not.toContain("+");
    expect(encoded).not.toContain("/");
    expect(encoded).not.toContain("=");

    const decoded = decodeSupplierCursor(encoded, validOrgId);
    expect(decoded).toEqual(validPayload);
  });

  it("rejects non-string or empty input", () => {
    expect(() => decodeSupplierCursor("", validOrgId)).toThrow(InvalidSupplierCursorError);
    expect(() => decodeSupplierCursor("   ", validOrgId)).toThrow(InvalidSupplierCursorError);
    expect(() => decodeSupplierCursor(null as unknown as string, validOrgId)).toThrow(
      InvalidSupplierCursorError,
    );
  });

  it("rejects non-base64url characters", () => {
    expect(() => decodeSupplierCursor("invalid+base64/char==", validOrgId)).toThrow(
      InvalidSupplierCursorError,
    );
  });

  it("rejects invalid JSON", () => {
    const invalidJson = Buffer.from("not-a-json-string", "utf-8").toString("base64url");
    expect(() => decodeSupplierCursor(invalidJson, validOrgId)).toThrow(InvalidSupplierCursorError);
  });

  it("rejects non-object or array JSON payloads", () => {
    const arrayJson = Buffer.from("[1, 2, 3]", "utf-8").toString("base64url");
    expect(() => decodeSupplierCursor(arrayJson, validOrgId)).toThrow(InvalidSupplierCursorError);

    const primitiveJson = Buffer.from('"string"', "utf-8").toString("base64url");
    expect(() => decodeSupplierCursor(primitiveJson, validOrgId)).toThrow(
      InvalidSupplierCursorError,
    );

    const nullJson = Buffer.from("null", "utf-8").toString("base64url");
    expect(() => decodeSupplierCursor(nullJson, validOrgId)).toThrow(InvalidSupplierCursorError);
  });

  it("rejects missing fields", () => {
    const missingCode = Buffer.from(
      JSON.stringify({ version: 1, organizationId: validOrgId }),
      "utf-8",
    ).toString("base64url");
    expect(() => decodeSupplierCursor(missingCode, validOrgId)).toThrow(InvalidSupplierCursorError);

    const missingOrg = Buffer.from(JSON.stringify({ version: 1, code: "acme" }), "utf-8").toString(
      "base64url",
    );
    expect(() => decodeSupplierCursor(missingOrg, validOrgId)).toThrow(InvalidSupplierCursorError);

    const missingVersion = Buffer.from(
      JSON.stringify({ organizationId: validOrgId, code: "acme" }),
      "utf-8",
    ).toString("base64url");
    expect(() => decodeSupplierCursor(missingVersion, validOrgId)).toThrow(
      InvalidSupplierCursorError,
    );
  });

  it("rejects unexpected extra fields", () => {
    const extraField = Buffer.from(
      JSON.stringify({
        version: 1,
        organizationId: validOrgId,
        code: "acme",
        extra: "forbidden",
      }),
      "utf-8",
    ).toString("base64url");
    expect(() => decodeSupplierCursor(extraField, validOrgId)).toThrow(InvalidSupplierCursorError);
  });

  it("rejects unsupported version numbers", () => {
    const wrongVersion = Buffer.from(
      JSON.stringify({ version: 2, organizationId: validOrgId, code: "acme" }),
      "utf-8",
    ).toString("base64url");
    expect(() => decodeSupplierCursor(wrongVersion, validOrgId)).toThrow(
      InvalidSupplierCursorError,
    );
  });

  it("rejects malformed organization UUID", () => {
    const malformedUuid = Buffer.from(
      JSON.stringify({ version: 1, organizationId: "not-a-uuid", code: "acme" }),
      "utf-8",
    ).toString("base64url");
    expect(() => decodeSupplierCursor(malformedUuid, "not-a-uuid")).toThrow(
      InvalidSupplierCursorError,
    );
  });

  it("rejects cross-organization cursor (different organizationId)", () => {
    const otherOrgId = "0191eb5a-3c22-7901-8fb5-03716d999999";
    const crossOrgCursor = encodeSupplierCursor({
      version: 1,
      organizationId: otherOrgId,
      code: "acme",
    });
    expect(() => decodeSupplierCursor(crossOrgCursor, validOrgId)).toThrow(
      InvalidSupplierCursorError,
    );
  });

  it("rejects invalid supplier codes", () => {
    const invalidCodes = [
      "A", // uppercase / too short
      "-leading",
      "trailing-",
      "consecutive--hyphen",
      "contains spaces",
      "a", // 1 char
      "a".repeat(64), // 64 chars
    ];

    for (const code of invalidCodes) {
      const cursor = Buffer.from(
        JSON.stringify({ version: 1, organizationId: validOrgId, code }),
        "utf-8",
      ).toString("base64url");
      expect(() => decodeSupplierCursor(cursor, validOrgId)).toThrow(InvalidSupplierCursorError);
    }
  });
});
