// ==============================================================================
// Database Configuration & Explicit Runtime Validation
// Validates DATABASE_URL without leaking sensitive values.
// ==============================================================================

export interface ApiDatabaseConfig {
  readonly databaseUrl: string;
}

export class DatabaseConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DatabaseConfigError";
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export interface DatabaseUrlValidationResult {
  readonly isValid: boolean;
  readonly error?: string;
}

/**
 * Validates a PostgreSQL connection URL format safely without echoing credentials.
 */
export function validateDatabaseUrl(rawUrl: string | undefined): DatabaseUrlValidationResult {
  if (!rawUrl || rawUrl.trim() === "") {
    return {
      isValid: false,
      error: "DATABASE_URL is not set or empty",
    };
  }

  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "postgresql:" && parsed.protocol !== "postgres:") {
      return {
        isValid: false,
        error: "DATABASE_URL protocol must be postgresql: or postgres:",
      };
    }
    return { isValid: true };
  } catch {
    return {
      isValid: false,
      error: "DATABASE_URL is not a valid URL",
    };
  }
}

/**
 * Resolves optional database configuration from an environment map.
 * Returns null if not configured or invalid.
 */
export function resolveDatabaseConfig(
  env: Record<string, string | undefined> = process.env,
): ApiDatabaseConfig | null {
  const rawUrl = env["DATABASE_URL"];
  const validation = validateDatabaseUrl(rawUrl);
  if (!validation.isValid) {
    return null;
  }
  return {
    databaseUrl: rawUrl!,
  };
}

/**
 * Reads database configuration strictly from an environment map.
 * Throws DatabaseConfigError if missing or invalid without leaking secret values.
 */
export function readRequiredDatabaseConfig(
  env: Record<string, string | undefined> = process.env,
): ApiDatabaseConfig {
  const rawUrl = env["DATABASE_URL"];
  const validation = validateDatabaseUrl(rawUrl);
  if (!validation.isValid) {
    throw new DatabaseConfigError(validation.error!);
  }
  return {
    databaseUrl: rawUrl!,
  };
}
