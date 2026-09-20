// ==============================================================================
// AcceptInvitationDto
// Validation rules for POST /v1/organization-invitations/accept.
// Enforces exactly 43-character Base64URL secret token format.
// ==============================================================================

import { IsNotEmpty, IsString, Length, Matches } from "class-validator";

const BASE64URL_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export class AcceptInvitationDto {
  @IsString({ message: "token must be a string" })
  @IsNotEmpty({ message: "token must not be empty" })
  @Length(43, 43, { message: "token must be exactly 43 characters" })
  @Matches(BASE64URL_TOKEN_PATTERN, {
    message: "token must consist only of Base64URL characters",
  })
  readonly token!: string;
}
