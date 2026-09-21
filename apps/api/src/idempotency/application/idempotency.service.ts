// ==============================================================================
// IdempotencyService
// Reusable idempotency enforcement within an existing PostgreSQL transaction.
// Implements the IN_PROGRESS → COMPLETED lifecycle with INSERT ... ON CONFLICT
// DO NOTHING + SELECT ... FOR UPDATE for race-free claim acquisition.
// Supports 24-hour replay window and expired-key reclaim without destroying
// historical audit evidence.
// ==============================================================================

import { Injectable } from "@nestjs/common";
import { Prisma } from "@procureflow/database";
import { IdempotencyKeyConflictError } from "../domain/idempotency-key-conflict.error.js";

/** Raw row shape returned by $queryRaw for idempotency_records. */
interface IdempotencyRecordRow {
  readonly id: string;
  readonly request_fingerprint: string;
  readonly status: string;
  readonly response_status_code: number | null;
  readonly response_body: Record<string, unknown> | null;
  readonly expires_at: Date;
}

/** Parameters for claiming an idempotency key. */
export interface IdempotencyClaimParams {
  readonly organizationId: string;
  readonly actorUserId: string;
  readonly operation: string;
  readonly idempotencyKey: string;
  readonly keyHash: string;
  readonly requestFingerprint: string;
}

/** Result of an idempotency-guarded execution. */
export interface IdempotencyOutcome {
  readonly replay: boolean;
  readonly statusCode: number;
  readonly body: Record<string, unknown>;
  readonly idempotencyRecordId: string;
}

@Injectable()
export class IdempotencyService {
  /**
   * Executes a business action under idempotency protection within an existing
   * PostgreSQL transaction.
   *
   * Flow:
   * 1. INSERT ... ON CONFLICT DO NOTHING to claim the key (IN_PROGRESS).
   * 2. SELECT ... FOR UPDATE to inspect the (potentially pre-existing) record.
   * 3. If we just claimed (our insert): execute callback, complete claim, return fresh result.
   * 4. If existing COMPLETED + not expired + matching fingerprint: return cached (replay).
   * 5. If existing COMPLETED + not expired + mismatched fingerprint: throw IdempotencyKeyConflictError.
   * 6. If existing IN_PROGRESS (committed visible): integrity conflict — fail closed.
   * 7. If expired (any status): reclaim key, execute callback, return fresh result.
   */
  async execute(
    tx: Prisma.TransactionClient,
    params: IdempotencyClaimParams,
    action: (
      idempotencyRecordId: string,
    ) => Promise<{ statusCode: number; body: Record<string, unknown> }>,
  ): Promise<IdempotencyOutcome> {
    const { organizationId, actorUserId, operation, keyHash, requestFingerprint } = params;

    // Step 1: Attempt to claim the key.
    const inserted: number = await tx.$executeRaw(Prisma.sql`
      INSERT INTO idempotency_records
        (organization_id, actor_user_id, operation, key_hash, request_fingerprint, status, expires_at)
      VALUES
        (${organizationId}::UUID, ${actorUserId}::UUID, ${operation}, ${keyHash}, ${requestFingerprint}, 'IN_PROGRESS', CURRENT_TIMESTAMP + INTERVAL '24 hours')
      ON CONFLICT (organization_id, actor_user_id, operation, key_hash)
      WHERE superseded_at IS NULL DO NOTHING
    `);

    // Step 2: Fetch the record (our insert or existing).
    const rows: IdempotencyRecordRow[] = await tx.$queryRaw(Prisma.sql`
      SELECT id, request_fingerprint, status, response_status_code, response_body, expires_at
      FROM idempotency_records
      WHERE organization_id = ${organizationId}::UUID
        AND actor_user_id = ${actorUserId}::UUID
        AND operation = ${operation}
        AND key_hash = ${keyHash}
      FOR UPDATE
    `);

    const record = rows[0];
    if (!record) {
      throw new Error(
        "Idempotency record not found after INSERT + SELECT. This indicates a database integrity failure.",
      );
    }

    // Step 3: We just claimed (new insert). Execute business logic.
    if (inserted === 1) {
      return this.executeAndComplete(tx, record.id, action);
    }

    // Steps 4-7: Record already existed.
    const isExpired = record.expires_at < new Date();

    // Step 7: Expired record — supersede and create new execution, preserving historical audit linkage.
    if (isExpired) {
      // First, mark the old execution as superseded (releases partial unique constraint)
      await tx.$executeRaw(Prisma.sql`
        UPDATE idempotency_records
        SET superseded_at = CURRENT_TIMESTAMP,
            superseded_by_id = NULL
        WHERE id = ${record.id}::UUID
      `);

      // Now insert the new execution record (partial unique constraint allows this)
      const newRecords: { id: string }[] = await tx.$queryRaw(Prisma.sql`
        INSERT INTO idempotency_records
          (organization_id, actor_user_id, operation, key_hash, request_fingerprint, status, expires_at)
        VALUES
          (${organizationId}::UUID, ${actorUserId}::UUID, ${operation}, ${keyHash}, ${requestFingerprint}, 'IN_PROGRESS', CURRENT_TIMESTAMP + INTERVAL '24 hours')
        RETURNING id
      `);

      if (!newRecords[0]) {
        throw new Error("Failed to create new idempotency record for expired key reclaim.");
      }

      const newRecordId = newRecords[0].id;

      // Update the old execution to link to the new one
      await tx.$executeRaw(Prisma.sql`
        UPDATE idempotency_records
        SET superseded_by_id = ${newRecordId}::UUID
        WHERE id = ${record.id}::UUID
      `);

      return this.executeAndComplete(tx, newRecordId, action);
    }

    // Step 4-5: Active (non-expired) completed record.
    if (record.status === "COMPLETED") {
      if (record.request_fingerprint !== requestFingerprint) {
        throw new IdempotencyKeyConflictError(params.idempotencyKey);
      }

      // Replay: return cached response. Fail closed on corrupt data.
      if (record.response_status_code === null || record.response_body === null) {
        throw new Error(
          "Idempotency record is COMPLETED but response data is missing. This indicates data corruption.",
        );
      }

      return {
        replay: true,
        statusCode: record.response_status_code,
        body: record.response_body,
        idempotencyRecordId: record.id,
      };
    }

    // Step 6: Committed visible IN_PROGRESS — integrity conflict. Fail closed.
    throw new Error(
      "Idempotency record is in IN_PROGRESS state from a previous committed transaction. " +
        "This indicates an integrity conflict. Do not re-execute business logic.",
    );
  }

  /**
   * Executes the business action and completes the idempotency claim in one go.
   */
  private async executeAndComplete(
    tx: Prisma.TransactionClient,
    recordId: string,
    action: (
      idempotencyRecordId: string,
    ) => Promise<{ statusCode: number; body: Record<string, unknown> }>,
  ): Promise<IdempotencyOutcome> {
    const result = await action(recordId);

    const bodyJson = JSON.stringify(result.body);
    await tx.$executeRaw(Prisma.sql`
      UPDATE idempotency_records
      SET status = 'COMPLETED',
          response_status_code = ${result.statusCode}::SMALLINT,
          response_body = ${bodyJson}::JSONB,
          completed_at = CURRENT_TIMESTAMP
      WHERE id = ${recordId}::UUID
    `);

    return {
      replay: false,
      statusCode: result.statusCode,
      body: result.body,
      idempotencyRecordId: recordId,
    };
  }
}
