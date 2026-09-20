import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { AcceptInvitationDto } from "./accept-invitation.dto.js";

describe("AcceptInvitationDto", () => {
  it("validates exactly 43-character Base64URL token", async () => {
    const validToken = "A".repeat(43);
    const plain = { token: validToken };
    const instance = plainToInstance(AcceptInvitationDto, plain);

    const errors = await validate(instance);
    expect(errors.length).toBe(0);
    expect(instance.token).toBe(validToken);
  });

  it("fails when token is not 43 characters", async () => {
    const invalidLengths = ["", "A".repeat(42), "A".repeat(44)];

    for (const token of invalidLengths) {
      const plain = { token };
      const instance = plainToInstance(AcceptInvitationDto, plain);
      const errors = await validate(instance);
      expect(errors.length).toBeGreaterThan(0);
    }
  });

  it("fails when token contains non-Base64URL characters", async () => {
    const invalidChars = [
      "A".repeat(42) + "+",
      "A".repeat(42) + "/",
      "A".repeat(42) + "=",
      "A".repeat(42) + " ",
      "A".repeat(42) + "@",
    ];

    for (const token of invalidChars) {
      const plain = { token };
      const instance = plainToInstance(AcceptInvitationDto, plain);
      const errors = await validate(instance);
      expect(errors.length).toBeGreaterThan(0);
    }
  });

  it("fails when token is missing or not a string", async () => {
    const invalidTypes = [null, undefined, 12345, {}];

    for (const token of invalidTypes) {
      const plain = { token };
      const instance = plainToInstance(AcceptInvitationDto, plain);
      const errors = await validate(instance);
      expect(errors.length).toBeGreaterThan(0);
    }
  });
});
