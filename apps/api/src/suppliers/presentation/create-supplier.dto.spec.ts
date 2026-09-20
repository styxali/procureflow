import "reflect-metadata";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { CreateSupplierDto } from "./create-supplier.dto.js";

describe("CreateSupplierDto", () => {
  async function validateDto(input: Record<string, unknown>) {
    const instance = plainToInstance(CreateSupplierDto, input);
    return validate(instance);
  }

  it("accepts valid supplier inputs", async () => {
    const validInputs = [
      { code: "acme", name: "ACME" },
      { code: "acme-industrial", name: "ACME Industrial" },
      { code: "supplier-2", name: "Supplier Two" },
      { code: "10-suppliers", name: "Ten Suppliers" },
      { code: "ab", name: "AB" },
      { code: "a".repeat(63), name: "A".repeat(200) },
    ];

    for (const input of validInputs) {
      const errors = await validateDto(input);
      expect(errors.length).toBe(0);
    }
  });

  it("trims name before validation", async () => {
    const input = {
      code: "acme",
      name: "   ACME Industrial   ",
    };
    const instance = plainToInstance(CreateSupplierDto, input);
    const errors = await validate(instance);
    expect(errors.length).toBe(0);
    expect(instance.name).toBe("ACME Industrial");
  });

  it("rejects whitespace-only or too short trimmed name", async () => {
    const invalidNames = ["", " ", "   ", "\t\n", "a"];
    for (const name of invalidNames) {
      const errors = await validateDto({ code: "acme", name });
      expect(errors.length).toBeGreaterThan(0);
      expect(errors.some((e) => e.property === "name")).toBe(true);
    }
  });

  it("rejects name exceeding 200 characters", async () => {
    const errors = await validateDto({
      code: "acme",
      name: "a".repeat(201),
    });
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0]?.property).toBe("name");
  });

  it("rejects invalid code formats", async () => {
    const invalidCodes = [
      "ACME", // uppercase
      "-acme", // leading hyphen
      "acme-", // trailing hyphen
      "acme--industrial", // consecutive hyphens
      "a", // 1 character
      "contains spaces", // spaces
      "acme_industrial", // underscores
      "a".repeat(64), // exceeds 63 characters
      "", // empty
    ];

    for (const code of invalidCodes) {
      const errors = await validateDto({ code, name: "Valid Name" });
      expect(errors.length).toBeGreaterThan(0);
      expect(errors.some((e) => e.property === "code")).toBe(true);
    }
  });

  it("rejects missing code or name", async () => {
    const missingCode = await validateDto({ name: "ACME" });
    expect(missingCode.length).toBeGreaterThan(0);
    expect(missingCode.some((e) => e.property === "code")).toBe(true);

    const missingName = await validateDto({ code: "acme" });
    expect(missingName.length).toBeGreaterThan(0);
    expect(missingName.some((e) => e.property === "name")).toBe(true);
  });

  it("rejects non-string values for code and name", async () => {
    const errors = await validateDto({ code: 12345, name: true });
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.some((e) => e.property === "code")).toBe(true);
    expect(errors.some((e) => e.property === "name")).toBe(true);
  });
});
