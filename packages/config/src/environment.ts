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
