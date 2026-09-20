import "reflect-metadata";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { ListSuppliersQueryDto } from "./list-suppliers-query.dto.js";

describe("ListSuppliersQueryDto", () => {
  async function validateDto(input: Record<string, unknown>) {
    const instance = plainToInstance(ListSuppliersQueryDto, input);
    return { errors: await validate(instance), instance };
  }

  it("defaults limit to 20 when omitted", async () => {
    const { errors, instance } = await validateDto({});
    expect(errors.length).toBe(0);
    expect(instance.limit).toBe(20);
    expect(instance.cursor).toBeUndefined();
  });

  it("accepts valid limits between 1 and 100", async () => {
    for (const limit of [1, 20, 50, 100]) {
      const { errors, instance } = await validateDto({ limit: String(limit) });
      expect(errors.length).toBe(0);
      expect(instance.limit).toBe(limit);
    }
  });

  it("accepts valid optional cursor string", async () => {
    const { errors, instance } = await validateDto({
      limit: "10",
      cursor: "opaque-cursor-value",
    });
    expect(errors.length).toBe(0);
    expect(instance.limit).toBe(10);
    expect(instance.cursor).toBe("opaque-cursor-value");
  });

  it("rejects limit less than 1 (e.g. 0 or negative)", async () => {
    const { errors: zeroErrors } = await validateDto({ limit: "0" });
    expect(zeroErrors.length).toBeGreaterThan(0);
    expect(zeroErrors[0]?.property).toBe("limit");

    const { errors: negErrors } = await validateDto({ limit: "-5" });
    expect(negErrors.length).toBeGreaterThan(0);
    expect(negErrors[0]?.property).toBe("limit");
  });

  it("rejects limit greater than 100", async () => {
    const { errors } = await validateDto({ limit: "101" });
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0]?.property).toBe("limit");
  });

  it("rejects non-integer limits", async () => {
    const { errors: floatErrors } = await validateDto({ limit: "10.5" });
    expect(floatErrors.length).toBeGreaterThan(0);
    expect(floatErrors[0]?.property).toBe("limit");

    const { errors: strErrors } = await validateDto({ limit: "not-a-number" });
    expect(strErrors.length).toBeGreaterThan(0);
    expect(strErrors[0]?.property).toBe("limit");
  });

  it("rejects non-string cursor", async () => {
    const { errors } = await validateDto({ cursor: 12345 });
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0]?.property).toBe("cursor");
  });
});
