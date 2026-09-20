// ==============================================================================
// CreateOrganizationDto
// HTTP input transfer object for POST /v1/organizations.
// Enforces slug slug-formatting and trims whitespace before validating name length.
// ==============================================================================

import { Transform } from "class-transformer";
import { IsNotEmpty, IsString, Length, Matches } from "class-validator";

export class CreateOrganizationDto {
  @IsString()
  @IsNotEmpty()
  @Length(3, 63, {
    message: "slug must be between 3 and 63 characters long",
  })
  @Matches(/^[a-z0-9]+(-[a-z0-9]+)*$/, {
    message:
      "slug must contain only lowercase alphanumeric characters and single hyphens without leading or trailing hyphens",
  })
  readonly slug!: string;

  @Transform(({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @Length(2, 200, {
    message: "name must be between 2 and 200 characters long after trimming",
  })
  readonly name!: string;
}
