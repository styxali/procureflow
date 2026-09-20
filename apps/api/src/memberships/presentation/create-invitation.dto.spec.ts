import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { CreateInvitationDto } from "./create-invitation.dto.js";

describe("CreateInvitationDto", () => {
  it("validates and normalizes valid email address", async () => {
    const plain = { email: "  BOB@Example.Test  " };
    const instance = plainToInstance(CreateInvitationDto, plain);

    const errors = await validate(instance);
    expect(errors.length).toBe(0);
    expect(instance.email).toBe("bob@example.test");
  });

  it("fails when email is empty or invalid", async () => {
    const invalidEmails = [
      "",
      "   ",
      "not-an-email",
      "@example.com",
      "user@",
      null,
      undefined,
      123,
    ];

    for (const email of invalidEmails) {
      const plain = { email };
      const instance = plainToInstance(CreateInvitationDto, plain);
      const errors = await validate(instance);
      expect(errors.length).toBeGreaterThan(0);
    }
  });

  it("fails when email exceeds 320 characters", async () => {
    const longEmail = "a".repeat(310) + "@example.com";
    const plain = { email: longEmail };
    const instance = plainToInstance(CreateInvitationDto, plain);
    const errors = await validate(instance);
    expect(errors.length).toBeGreaterThan(0);
  });
});
