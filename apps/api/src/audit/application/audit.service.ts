// ==============================================================================
// AuditService
// Records durable audit log entries within an existing PostgreSQL transaction.
// Append-only: audit_log_entries grants SELECT + INSERT only (no UPDATE/DELETE).
// ==============================================================================

import { Injectable } from "@nestjs/common";
import { type Prisma } from "@procureflow/database";

/** Parameters for recording an audit log entry. */
export interface AuditRecordParams {
  readonly organizationId: string;
  readonly actorUserId: string;
  readonly action: string;
  readonly resourceType: string;
  readonly resourceId: string;
  readonly metadata?: Record<string, unknown>;
  readonly idempotencyRecordId?: string | null;
}

@Injectable()
export class AuditService {
  /**
   * Appends an audit log entry within the provided transaction.
   * Executes under RLS: organization_id must match app.current_organization_id
   * and actor_user_id must match app.current_user_id.
   */
  async record(tx: Prisma.TransactionClient, params: AuditRecordParams): Promise<void> {
    await tx.auditLogEntry.create({
      data: {
        organizationId: params.organizationId,
        actorUserId: params.actorUserId,
        action: params.action,
        resourceType: params.resourceType,
        resourceId: params.resourceId,
        metadata: (params.metadata ?? {}) as Prisma.InputJsonValue,
        idempotencyRecordId: params.idempotencyRecordId ?? null,
      },
    });
  }
}
