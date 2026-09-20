import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { CreateOrganizationDto } from "./create-organization.dto.js";

describe("CreateOrganizationDto Validation", () => {
  async function validateDto(input: Record<string, unknown>) {
    const dto = plainToInstance(CreateOrganizationDto, input);
    const errors = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
      forbidUnknownValues: true,
    });
    return { dto, errors };
  }

  describe("valid inputs", () => {
    it("accepts valid alphanumeric slug and trimmed name", async () => {
      const { dto, errors } = await validateDto({
        slug: "solidstorm",
        name: " SolidStorm ",
      });

      expect(errors).toHaveLength(0);
      expect(dto.slug).toBe("solidstorm");
      expect(dto.name).toBe("SolidStorm"); // Transformed/trimmed
    });

    it("accepts hyphenated multi-segment slugs within 3..63 length", async () => {
      const validSlugs = [
        "abc",
        "solid-storm",
        "a-b-c",
        "corp-123-prod",
        "a".repeat(63), // 63 chars
      ];

      for (const slug of validSlugs) {
        const { errors } = await validateDto({
          slug,
          name: "Valid Corp",
        });
        expect(errors).toHaveLength(0);
      }
    });

    it("accepts name of length 2 and length 200 after trimming", async () => {
      const { errors: errors2 } = await validateDto({
        slug: "corp-two",
        name: "  AB  ",
      });
      expect(errors2).toHaveLength(0);

      const { errors: errors200 } = await validateDto({
        slug: "corp-max",
        name: "  " + "A".repeat(200) + "  ",
      });
      expect(errors200).toHaveLength(0);
    });
  });

  describe("slug validation", () => {
    it("rejects slug shorter than 3 characters", async () => {
      const { errors } = await validateDto({
        slug: "ab",
        name: "Valid Name",
      });
      expect(errors.some((e) => e.property === "slug")).toBe(true);
    });

    it("rejects slug longer than 63 characters", async () => {
      const { errors } = await validateDto({
        slug: "a".repeat(64),
        name: "Valid Name",
      });
      expect(errors.some((e) => e.property === "slug")).toBe(true);
    });

    it("rejects uppercase characters in slug", async () => {
      const { errors } = await validateDto({
        slug: "SolidStorm",
        name: "Valid Name",
      });
      expect(errors.some((e) => e.property === "slug")).toBe(true);
    });

    it("rejects leading hyphen in slug", async () => {
      const { errors } = await validateDto({
        slug: "-solidstorm",
        name: "Valid Name",
      });
      expect(errors.some((e) => e.property === "slug")).toBe(true);
    });

    it("rejects trailing hyphen in slug", async () => {
      const { errors } = await validateDto({
        slug: "solidstorm-",
        name: "Valid Name",
      });
      expect(errors.some((e) => e.property === "slug")).toBe(true);
    });

    it("rejects consecutive hyphens in slug", async () => {
      const { errors } = await validateDto({
        slug: "solid--storm",
        name: "Valid Name",
      });
      expect(errors.some((e) => e.property === "slug")).toBe(true);
    });

    it("rejects underscores or special characters in slug", async () => {
      const { errors } = await validateDto({
        slug: "solid_storm",
        name: "Valid Name",
      });
      expect(errors.some((e) => e.property === "slug")).toBe(true);
    });
  });

  describe("name validation and trimming", () => {
    it("rejects whitespace-only name because effective trimmed length is 0", async () => {
      const { errors } = await validateDto({
        slug: "solidstorm",
        name: "    ",
      });
      expect(errors.some((e) => e.property === "name")).toBe(true);
    });

    it("rejects name with effective trimmed length of 1 character (< 2)", async () => {
      const { errors } = await validateDto({
        slug: "solidstorm",
        name: "   A   ",
      });
      expect(errors.some((e) => e.property === "name")).toBe(true);
    });

    it("rejects name with effective trimmed length greater than 200", async () => {
      const { errors } = await validateDto({
        slug: "solidstorm",
        name: "A".repeat(201),
      });
      expect(errors.some((e) => e.property === "name")).toBe(true);
    });

    it("rejects non-string name", async () => {
      const { errors } = await validateDto({
        slug: "solidstorm",
        name: 12345,
      });
      expect(errors.some((e) => e.property === "name")).toBe(true);
    });
  });
});
