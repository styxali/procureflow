// ==============================================================================
// DatabaseModule
// Provides and exports DatabaseService, DATABASE_CONFIG, and DATABASE_CLIENT.
// Restores explicit provider dependency direction:
// DATABASE_CONFIG -> databaseClientProvider (DATABASE_CLIENT) -> DatabaseService
// ==============================================================================

import { Module, type FactoryProvider } from "@nestjs/common";
import { createDatabaseClient, type PrismaClient } from "@procureflow/database";
import { resolveDatabaseConfig, type ApiDatabaseConfig } from "./database.config.js";
import { DatabaseService } from "./database.service.js";
import { DATABASE_CLIENT, DATABASE_CONFIG } from "./database.tokens.js";

export const databaseClientProvider: FactoryProvider<PrismaClient> = {
  provide: DATABASE_CLIENT,
  useFactory: (config: ApiDatabaseConfig | null): PrismaClient => {
    const connectionString = config?.databaseUrl || "postgresql://unconfigured:5432/unconfigured";
    const client = createDatabaseClient({ connectionString });

    let isDisconnecting = false;
    const originalDisconnect = client.prisma.$disconnect.bind(client.prisma);
    client.prisma.$disconnect = async (): Promise<void> => {
      if (isDisconnecting) {
        return;
      }
      isDisconnecting = true;
      await originalDisconnect();
      await client.pool.end();
    };

    return client.prisma;
  },
  inject: [DATABASE_CONFIG],
};

@Module({
  providers: [
    {
      provide: DATABASE_CONFIG,
      useFactory: () => resolveDatabaseConfig(process.env),
    },
    databaseClientProvider,
    DatabaseService,
  ],
  exports: [DatabaseService, DATABASE_CONFIG, DATABASE_CLIENT],
})
export class DatabaseModule {}
