// ==============================================================================
// configureApplication
// Shared application configuration boundary for production bootstrap and tests.
// Owns URI versioning and global validation pipe configuration.
// ==============================================================================

import { INestApplication, ValidationPipe, VersioningType } from "@nestjs/common";

/**
 * Applies shared application-level middleware, versioning, and validation pipes
 * across both the production bootstrap process and all integration test harnesses.
 */
export function configureApplication(app: INestApplication): INestApplication {
  app.enableVersioning({
    type: VersioningType.URI,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      forbidUnknownValues: true,
      stopAtFirstError: false,
      transform: true,
      transformOptions: {
        enableImplicitConversion: false,
      },
      validationError: {
        target: false,
        value: false,
      },
    }),
  );

  return app;
}
