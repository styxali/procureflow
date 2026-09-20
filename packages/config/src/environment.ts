export class MissingEnvironmentVariableError extends Error {
  public readonly variableName: string;

  constructor(variableName: string) {
    super(`Required environment variable "${variableName}" is not set or empty`);
    this.name = "MissingEnvironmentVariableError";
    this.variableName = variableName;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export function readRequiredEnvironmentVariable(
  name: string,
  environment: Record<string, string | undefined> = process.env,
): string {
  const value = environment[name];

  if (value === undefined || value.trim() === "") {
    throw new MissingEnvironmentVariableError(name);
  }

  return value;
}

export function readOptionalEnvironmentVariable(
  name: string,
  fallback: string,
  environment: Record<string, string | undefined> = process.env,
): string {
  const value = environment[name];

  if (value === undefined || value.trim() === "") {
    return fallback;
  }

  return value;
}

export const DEFAULT_DEV_OIDC_ISSUER = "http://localhost:8080/realms/procureflow";
export const DEFAULT_DEV_OIDC_AUDIENCE = "procureflow-api";
export const DEFAULT_DEV_OIDC_JWKS_URL =
  "http://localhost:8080/realms/procureflow/protocol/openid-connect/certs";
