// ==============================================================================
// CreateInvitationDto
// Validation rules for POST /v1/organizations/:organizationId/invitations.
// Enforces trimmed, lowercase, valid email syntax up to 320 characters.
// ==============================================================================

import { Transform } from "class-transformer";
import { IsEmail, IsNotEmpty, IsString, MaxLength } from "class-validator";

export class CreateInvitationDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === "string" ? value.trim().toLowerCase() : value,
  )
  @IsString({ message: "email must be a string" })
  @IsNotEmpty({ message: "email must not be empty" })
  @IsEmail({}, { message: "email must be a valid email address" })
  @MaxLength(320, { message: "email must not exceed 320 characters" })
  readonly email!: string;
}
