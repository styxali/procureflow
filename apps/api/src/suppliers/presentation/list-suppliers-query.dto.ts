// ==============================================================================
// ListSuppliersQueryDto
// Query parameter validation for GET /v1/organizations/:organizationId/suppliers.
// Enforces positive integer limit (1-100, default 20) and optional opaque cursor.
// ==============================================================================

import { Type } from "class-transformer";
import { IsInt, IsOptional, IsString, Max, Min } from "class-validator";

export class ListSuppliersQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: "limit must be an integer" })
  @Min(1, { message: "limit must be at least 1" })
  @Max(100, { message: "limit must not exceed 100" })
  readonly limit: number = 20;

  @IsOptional()
  @IsString({ message: "cursor must be a string" })
  readonly cursor?: string;
}
