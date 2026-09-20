// ==============================================================================
// OIDC Authentication Configuration
// Validates OIDC_ISSUER, OIDC_AUDIENCE, and OIDC_JWKS_URL without leaking secrets.
// ==============================================================================

import {
  DEFAULT_DEV_OIDC_ISSUER,
  DEFAULT_DEV_OIDC_AUDIENCE,
  DEFAULT_DEV_OIDC_JWKS_URL,
} from "@procureflow/config";

export interface ApiOidcConfig {
  readonly issuer: string;
  readonly audience: string;
  readonly jwksUrl: string;
}

export class OidcConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OidcConfigError";
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export interface OidcConfigValidationResult {
  readonly isValid: boolean;
  readonly error?: string;
}

function validateHttpUrl(rawUrl: string | undefined, varName: string): OidcConfigValidationResult {
  if (!rawUrl || rawUrl.trim() === "") {
    return {
      isValid: false,
      error: `${varName} is not set or empty`,
    };
  }

  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return {
        isValid: false,
        error: `${varName} protocol must be http: or https:`,
      };
    }
    return { isValid: true };
  } catch {
    return {
      isValid: false,
      error: `${varName} is not a valid URL`,
    };
  }
}

export function validateOidcConfig(
  env: Record<string, string | undefined> = process.env,
): OidcConfigValidationResult {
  const isProduction = env["NODE_ENV"] === "production";

  const rawIssuer = env["OIDC_ISSUER"] ?? (isProduction ? undefined : DEFAULT_DEV_OIDC_ISSUER);
  const rawAudience =
    env["OIDC_AUDIENCE"] ?? (isProduction ? undefined : DEFAULT_DEV_OIDC_AUDIENCE);
  const rawJwksUrl = env["OIDC_JWKS_URL"] ?? (isProduction ? undefined : DEFAULT_DEV_OIDC_JWKS_URL);

  const issuerCheck = validateHttpUrl(rawIssuer, "OIDC_ISSUER");
  if (!issuerCheck.isValid) {
    return issuerCheck;
  }

  if (!rawAudience || rawAudience.trim() === "") {
    return {
      isValid: false,
      error: "OIDC_AUDIENCE is not set or empty",
    };
  }

  const jwksCheck = validateHttpUrl(rawJwksUrl, "OIDC_JWKS_URL");
  if (!jwksCheck.isValid) {
    return jwksCheck;
  }

  return { isValid: true };
}

export function readRequiredOidcConfig(
  env: Record<string, string | undefined> = process.env,
): ApiOidcConfig {
  const validation = validateOidcConfig(env);
  if (!validation.isValid) {
    throw new OidcConfigError(validation.error!);
  }

  return buildOidcConfig(env);
}

function buildOidcConfig(env: Record<string, string | undefined>): ApiOidcConfig {
  return {
    issuer: (env["OIDC_ISSUER"] ?? DEFAULT_DEV_OIDC_ISSUER).trim(),
    audience: (env["OIDC_AUDIENCE"] ?? DEFAULT_DEV_OIDC_AUDIENCE).trim(),
    jwksUrl: (env["OIDC_JWKS_URL"] ?? DEFAULT_DEV_OIDC_JWKS_URL).trim(),
  };
}

export function resolveOidcConfig(
  env: Record<string, string | undefined> = process.env,
): ApiOidcConfig | null {
  const validation = validateOidcConfig(env);
  if (!validation.isValid) {
    return null;
  }

  return buildOidcConfig(env);
}
