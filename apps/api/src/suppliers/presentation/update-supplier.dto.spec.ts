import "reflect-metadata";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { UpdateSupplierDto } from "./update-supplier.dto.js";

describe("UpdateSupplierDto", () => {
  async function validateDto(input: Record<string, unknown>) {
    const instance = plainToInstance(UpdateSupplierDto, input);
    return validate(instance);
  }

  it("accepts valid partial updates", async () => {
    const inputs = [
      { code: "acme-industrial" },
      { name: "ACME Industrial" },
      { code: "acme-industrial", name: "ACME Industrial" },
    ];

    for (const input of inputs) {
      const errors = await validateDto(input);
      expect(errors.length).toBe(0);
    }
  });

  it("trims name when provided", async () => {
    const instance = plainToInstance(UpdateSupplierDto, {
      name: "   ACME Industrial   ",
    });

    const errors = await validate(instance);
    expect(errors.length).toBe(0);
    expect(instance.name).toBe("ACME Industrial");
  });

  it("rejects payload with no updatable fields", async () => {
    const errors = await validateDto({});

    expect(errors.length).toBeGreaterThan(0);
    expect(errors.some((error) => error.property === "code")).toBe(true);
    expect(errors.some((error) => error.property === "name")).toBe(true);
  });

  it("rejects invalid code and invalid name values", async () => {
    const errors = await validateDto({
      code: "INVALID_CODE",
      name: " ",
    });

    expect(errors.length).toBeGreaterThan(0);
    expect(errors.some((error) => error.property === "code")).toBe(true);
    expect(errors.some((error) => error.property === "name")).toBe(true);
  });

  it("rejects code shorter than 2 characters", async () => {
    const errors = await validateDto({
      code: "a",
      name: "Valid Name",
    });

    expect(errors.length).toBeGreaterThan(0);
    expect(errors.some((error) => error.property === "code")).toBe(true);
  });

  it("rejects non-string code and name values", async () => {
    const errors = await validateDto({
      code: 42,
      name: false,
    });

    expect(errors.length).toBeGreaterThan(0);
    expect(errors.some((error) => error.property === "code")).toBe(true);
    expect(errors.some((error) => error.property === "name")).toBe(true);
  });
});
