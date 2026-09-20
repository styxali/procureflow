import * as DatabaseModule from "./index.js";

describe("@procureflow/database module exports", () => {
  it("exports all public types and functions", () => {
    expect(DatabaseModule.createDatabaseClient).toBeDefined();
    expect(DatabaseModule.createDirectPool).toBeDefined();
    expect(DatabaseModule.createDirectClient).toBeDefined();
    expect(DatabaseModule.validateConnectionBudget).toBeDefined();
    expect(DatabaseModule.assertConnectionBudgetValid).toBeDefined();
    expect(DatabaseModule.DEFAULT_BUDGET_SETTINGS).toBeDefined();
    expect(DatabaseModule.getDatabaseConfigFromEnv).toBeDefined();
    expect(DatabaseModule.redactDatabaseUrl).toBeDefined();
    expect(DatabaseModule.DEFAULT_POOL_CONFIG).toBeDefined();
    expect(DatabaseModule.DEFAULT_DEV_DATABASE_URL).toBeDefined();
    expect(DatabaseModule.DEFAULT_DEV_DIRECT_DATABASE_URL).toBeDefined();
    expect(DatabaseModule.PrismaClient).toBeDefined();
    expect(DatabaseModule.runInTenantTransaction).toBeDefined();
  });
});
