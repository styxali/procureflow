// ==============================================================================
// UpdateSupplierDto
// Validation rules for PATCH /v1/organizations/:organizationId/suppliers/:supplierId.
// At least one of code or name must be provided. Same code/name rules as create.
// ==============================================================================

import { Transform } from "class-transformer";
import { IsString, IsNotEmpty, Matches, MaxLength, MinLength, ValidateIf } from "class-validator";

const SUPPLIER_CODE_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export class UpdateSupplierDto {
  @ValidateIf((o: UpdateSupplierDto) => o.code !== undefined || o.name === undefined)
  @IsString({ message: "code must be a string" })
  @IsNotEmpty({ message: "code must not be empty" })
  @MinLength(2, { message: "code must be at least 2 characters long" })
  @MaxLength(63, { message: "code must not exceed 63 characters" })
  @Matches(SUPPLIER_CODE_PATTERN, {
    message:
      "code must contain only lowercase ASCII letters and digits separated by single hyphens",
  })
  readonly code?: string;

  @Transform(({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value))
  @ValidateIf((o: UpdateSupplierDto) => o.name !== undefined || o.code === undefined)
  @IsString({ message: "name must be a string" })
  @IsNotEmpty({ message: "name must not be empty" })
  @MinLength(2, { message: "name must be at least 2 characters long" })
  @MaxLength(200, { message: "name must not exceed 200 characters" })
  readonly name?: string;
}
