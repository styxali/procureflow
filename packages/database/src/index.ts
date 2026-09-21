// ==============================================================================
// @procureflow/database Public API Entrypoint
// ==============================================================================

export { createDatabaseClient, type DatabaseClient, type DatabaseClientOptions } from "./client.js";

export { createDirectPool, createDirectClient } from "./direct.js";

export {
  getDatabaseConfigFromEnv,
  redactDatabaseUrl,
  DEFAULT_DEV_DATABASE_URL,
  DEFAULT_DEV_DIRECT_DATABASE_URL,
  DEFAULT_POOL_CONFIG,
  type DatabaseConfig,
  type DatabasePoolConfig,
} from "./config.js";

export {
  validateConnectionBudget,
  assertConnectionBudgetValid,
  DEFAULT_BUDGET_SETTINGS,
  type ConnectionBudgetSettings,
  type ConnectionBudgetResult,
} from "./budget.js";

export {
  runInTenantTransaction,
  type TenantTransactionClient,
  type TenantTransactionOperation,
  type TenantTransactionOptions,
} from "./tenant.js";

export {
  runInAuthenticatedTransaction,
  runInAuthorizedTenantTransaction,
  OrganizationMembershipRequiredError,
  type AuthenticatedIdentity,
  type AuthenticatedTransactionOptions,
  type AuthorizedTenantContext,
  type DatabaseClientLike,
  setTransactionLocalInvitationId,
} from "./auth-transaction.js";

export {
  PrismaClient,
  Prisma,
  OrganizationRole,
  type Organization,
  type Supplier,
  type User,
  type OrganizationMembership,
  type OrganizationInvitation,
  type IdempotencyRecord,
  type AuditLogEntry,
} from "./generated/prisma/client.js";
