// ==============================================================================
// IdempotencyService Unit Tests
// ==============================================================================

import { IdempotencyService, type IdempotencyClaimParams } from "./idempotency.service.js";
import { IdempotencyKeyConflictError } from "../domain/idempotency-key-conflict.error.js";

describe("IdempotencyService", () => {
  let service: IdempotencyService;
  let mockTx: {
    $executeRaw: jest.Mock;
    $queryRaw: jest.Mock;
  };

  const baseParams: IdempotencyClaimParams = {
    organizationId: "org-123",
    actorUserId: "user-456",
    operation: "supplier.create.v1",
    idempotencyKey: "550e8400-e29b-41d4-a716-446655440000",
    keyHash: "abc123def456",
    requestFingerprint: "fp-hash-123",
  };

  const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const pastDate = new Date(Date.now() - 1000);

  beforeEach(() => {
    service = new IdempotencyService();
    mockTx = {
      $executeRaw: jest.fn(),
      $queryRaw: jest.fn(),
    };
  });

  describe("new claim (first-time execution)", () => {
    it("executes action and completes the claim", async () => {
      // INSERT succeeds (1 row)
      mockTx.$executeRaw.mockResolvedValueOnce(1);
      // SELECT FOR UPDATE returns the new record
      mockTx.$queryRaw.mockResolvedValueOnce([
        {
          id: "record-1",
          request_fingerprint: baseParams.requestFingerprint,
          status: "IN_PROGRESS",
          response_status_code: null,
          response_body: null,
          expires_at: futureDate,
        },
      ]);
      // UPDATE to COMPLETED
      mockTx.$executeRaw.mockResolvedValueOnce(1);

      const action = jest.fn().mockResolvedValue({
        statusCode: 201,
        body: { id: "supplier-1", code: "acme" },
      });

      const outcome = await service.execute(mockTx as never, baseParams, action);

      expect(action).toHaveBeenCalledWith("record-1");
      expect(outcome.replay).toBe(false);
      expect(outcome.statusCode).toBe(201);
      expect(outcome.body).toEqual({ id: "supplier-1", code: "acme" });
      expect(outcome.idempotencyRecordId).toBe("record-1");
      // INSERT + UPDATE to COMPLETED
      expect(mockTx.$executeRaw).toHaveBeenCalledTimes(2);
    });
  });

  describe("replay (matching fingerprint)", () => {
    it("returns cached response without executing action", async () => {
      // INSERT conflict (0 rows)
      mockTx.$executeRaw.mockResolvedValueOnce(0);
      // SELECT FOR UPDATE returns COMPLETED record
      mockTx.$queryRaw.mockResolvedValueOnce([
        {
          id: "record-1",
          request_fingerprint: baseParams.requestFingerprint,
          status: "COMPLETED",
          response_status_code: 201,
          response_body: { id: "supplier-1", code: "acme" },
          expires_at: futureDate,
        },
      ]);

      const action = jest.fn();

      const outcome = await service.execute(mockTx as never, baseParams, action);

      expect(action).not.toHaveBeenCalled();
      expect(outcome.replay).toBe(true);
      expect(outcome.statusCode).toBe(201);
      expect(outcome.body).toEqual({ id: "supplier-1", code: "acme" });
      expect(outcome.idempotencyRecordId).toBe("record-1");
    });
  });

  describe("fingerprint mismatch", () => {
    it("throws IdempotencyKeyConflictError", async () => {
      // INSERT conflict (0 rows)
      mockTx.$executeRaw.mockResolvedValueOnce(0);
      // SELECT returns COMPLETED with different fingerprint
      mockTx.$queryRaw.mockResolvedValueOnce([
        {
          id: "record-1",
          request_fingerprint: "different-fingerprint",
          status: "COMPLETED",
          response_status_code: 201,
          response_body: { id: "supplier-1" },
          expires_at: futureDate,
        },
      ]);

      await expect(service.execute(mockTx as never, baseParams, jest.fn())).rejects.toThrow(
        IdempotencyKeyConflictError,
      );
    });
  });

  describe("committed IN_PROGRESS (integrity conflict)", () => {
    it("throws an error without re-executing business logic", async () => {
      // INSERT conflict (0 rows)
      mockTx.$executeRaw.mockResolvedValueOnce(0);
      // SELECT returns IN_PROGRESS (committed from another transaction)
      mockTx.$queryRaw.mockResolvedValueOnce([
        {
          id: "record-1",
          request_fingerprint: baseParams.requestFingerprint,
          status: "IN_PROGRESS",
          response_status_code: null,
          response_body: null,
          expires_at: futureDate,
        },
      ]);

      const action = jest.fn();

      await expect(service.execute(mockTx as never, baseParams, action)).rejects.toThrow(
        "Idempotency record is in IN_PROGRESS state",
      );
      expect(action).not.toHaveBeenCalled();
    });
  });

  describe("expired key reclaim", () => {
    it("reclaims expired record via supersession and executes action", async () => {
      // INSERT conflict (0 rows)
      mockTx.$executeRaw.mockResolvedValueOnce(0);
      // SELECT returns expired COMPLETED record
      mockTx.$queryRaw.mockResolvedValueOnce([
        {
          id: "record-1",
          request_fingerprint: "old-fingerprint",
          status: "COMPLETED",
          response_status_code: 201,
          response_body: { id: "old-supplier" },
          expires_at: pastDate,
        },
      ]);
      // UPDATE old record to mark as superseded (releases partial unique constraint)
      mockTx.$executeRaw.mockResolvedValueOnce(1);
      // INSERT new record (via raw SQL)
      mockTx.$queryRaw.mockResolvedValueOnce([{ id: "record-2" }]);
      // UPDATE old record to link superseded_by_id to new record
      mockTx.$executeRaw.mockResolvedValueOnce(1);
      // UPDATE new record to COMPLETED
      mockTx.$executeRaw.mockResolvedValueOnce(1);

      const action = jest.fn().mockResolvedValue({
        statusCode: 201,
        body: { id: "new-supplier", code: "new-code" },
      });

      const outcome = await service.execute(mockTx as never, baseParams, action);

      expect(action).toHaveBeenCalledWith("record-2");
      expect(outcome.replay).toBe(false);
      expect(outcome.statusCode).toBe(201);
      expect(outcome.body).toEqual({ id: "new-supplier", code: "new-code" });
      // INSERT attempt + supersede UPDATE + linkage UPDATE + completion UPDATE
      expect(mockTx.$executeRaw).toHaveBeenCalledTimes(4);
      expect(mockTx.$queryRaw).toHaveBeenCalledTimes(2); // Initial SELECT + INSERT RETURNING
    });
  });

  describe("expired reclaim creation failure", () => {
    it("throws when the superseded replacement row cannot be inserted", async () => {
      mockTx.$executeRaw.mockResolvedValueOnce(0);
      mockTx.$queryRaw.mockResolvedValueOnce([
        {
          id: "record-1",
          request_fingerprint: "old-fingerprint",
          status: "COMPLETED",
          response_status_code: 201,
          response_body: { id: "old-supplier" },
          expires_at: pastDate,
        },
      ]);
      mockTx.$executeRaw.mockResolvedValueOnce(1);
      mockTx.$queryRaw.mockResolvedValueOnce([]);

      const action = jest.fn();

      await expect(service.execute(mockTx as never, baseParams, action)).rejects.toThrow(
        "Failed to create new idempotency record for expired key reclaim.",
      );
      expect(action).not.toHaveBeenCalled();
    });
  });

  describe("corrupt COMPLETED record (fail-closed)", () => {
    it("throws when response_body is null on COMPLETED record", async () => {
      mockTx.$executeRaw.mockResolvedValueOnce(0);
      mockTx.$queryRaw.mockResolvedValueOnce([
        {
          id: "record-1",
          request_fingerprint: baseParams.requestFingerprint,
          status: "COMPLETED",
          response_status_code: 201,
          response_body: null,
          expires_at: futureDate,
        },
      ]);

      await expect(service.execute(mockTx as never, baseParams, jest.fn())).rejects.toThrow(
        "response data is missing",
      );
    });

    it("throws when response_status_code is null on COMPLETED record", async () => {
      mockTx.$executeRaw.mockResolvedValueOnce(0);
      mockTx.$queryRaw.mockResolvedValueOnce([
        {
          id: "record-1",
          request_fingerprint: baseParams.requestFingerprint,
          status: "COMPLETED",
          response_status_code: null,
          response_body: { id: "supplier-1" },
          expires_at: futureDate,
        },
      ]);

      await expect(service.execute(mockTx as never, baseParams, jest.fn())).rejects.toThrow(
        "response data is missing",
      );
    });
  });

  describe("missing record after INSERT + SELECT", () => {
    it("throws a database integrity error", async () => {
      mockTx.$executeRaw.mockResolvedValueOnce(1);
      mockTx.$queryRaw.mockResolvedValueOnce([]);

      await expect(service.execute(mockTx as never, baseParams, jest.fn())).rejects.toThrow(
        "Idempotency record not found",
      );
    });
  });
});
