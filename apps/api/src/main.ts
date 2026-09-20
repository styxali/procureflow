import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.js";
import { configureApplication } from "./configure-application.js";

export async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  configureApplication(app);

  const host = process.env.HOST || "0.0.0.0";
  const rawPort = process.env.PORT || "3000";
  const port = parseInt(rawPort, 10);

  if (Number.isNaN(port) || port <= 0 || port > 65535) {
    throw new Error(`Invalid PORT configuration: "${rawPort}"`);
  }

  await app.listen(port, host);
  console.log(`[procureflow-api] listening on ${host}:${port}`);
}

bootstrap().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[procureflow-api] bootstrap failed: ${message}`);
  process.exit(1);
});
