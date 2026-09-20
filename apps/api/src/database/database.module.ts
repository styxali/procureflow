// ==============================================================================
// DatabaseModule
// Provides and exports DatabaseService and DATABASE_CONFIG.
// ==============================================================================

import { Module } from "@nestjs/common";
import { resolveDatabaseConfig } from "./database.config.js";
import { DatabaseService } from "./database.service.js";
import { DATABASE_CONFIG } from "./database.tokens.js";

@Module({
  providers: [
    {
      provide: DATABASE_CONFIG,
      useFactory: () => resolveDatabaseConfig(process.env),
    },
    DatabaseService,
  ],
  exports: [DatabaseService, DATABASE_CONFIG],
})
export class DatabaseModule {}
