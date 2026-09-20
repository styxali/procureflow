import { INestApplication, ValidationPipe, VersioningType } from "@nestjs/common";
import { configureApplication } from "./configure-application.js";

describe("configureApplication", () => {
  let mockApp: INestApplication;
  let mockEnableVersioning: jest.Mock;
  let mockUseGlobalPipes: jest.Mock;
  let mockEnableShutdownHooks: jest.Mock;
  let capturedPipe: ValidationPipe | null = null;
  let capturedVersioning: { type: VersioningType } | null = null;

  beforeEach(() => {
    capturedPipe = null;
    capturedVersioning = null;

    mockEnableVersioning = jest.fn().mockImplementation((options: { type: VersioningType }) => {
      capturedVersioning = options;
    });
    mockUseGlobalPipes = jest.fn().mockImplementation((pipe: ValidationPipe) => {
      capturedPipe = pipe;
    });
    mockEnableShutdownHooks = jest.fn();

    mockApp = {
      enableVersioning: mockEnableVersioning,
      useGlobalPipes: mockUseGlobalPipes,
      enableShutdownHooks: mockEnableShutdownHooks,
    } as unknown as INestApplication;
  });

  it("configures URI versioning", () => {
    configureApplication(mockApp);

    expect(mockEnableVersioning).toHaveBeenCalledTimes(1);
    expect(capturedVersioning).toEqual({
      type: VersioningType.URI,
    });
  });

  it("does not call enableShutdownHooks directly (preserves PF-06 lifecycle ownership)", () => {
    configureApplication(mockApp);

    expect(mockEnableShutdownHooks).not.toHaveBeenCalled();
  });

  it("configures global ValidationPipe with strict security options", () => {
    configureApplication(mockApp);

    expect(mockUseGlobalPipes).toHaveBeenCalledTimes(1);
    expect(capturedPipe).toBeInstanceOf(ValidationPipe);

    // Verify pipe internal options
    const pipe = capturedPipe as unknown as {
      validatorOptions: {
        whitelist: boolean;
        forbidNonWhitelisted: boolean;
        forbidUnknownValues: boolean;
        stopAtFirstError: boolean;
        validationError: { target: boolean; value: boolean };
      };
      isTransformEnabled: boolean;
      transformOptions: { enableImplicitConversion: boolean };
    };

    expect(pipe.validatorOptions.whitelist).toBe(true);
    expect(pipe.validatorOptions.forbidNonWhitelisted).toBe(true);
    expect(pipe.validatorOptions.forbidUnknownValues).toBe(true);
    expect(pipe.validatorOptions.stopAtFirstError).toBe(false);
    expect(pipe.validatorOptions.validationError.target).toBe(false);
    expect(pipe.validatorOptions.validationError.value).toBe(false);
    expect(pipe.isTransformEnabled).toBe(true);
    expect(pipe.transformOptions.enableImplicitConversion).toBe(false);
  });

  it("returns the configured application instance for chaining", () => {
    const result = configureApplication(mockApp);
    expect(result).toBe(mockApp);
  });
});
