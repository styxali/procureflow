// ==============================================================================
// AuditService Unit Tests
// ==============================================================================

import { AuditService } from "./audit.service.js";

describe("AuditService", () => {
  let service: AuditService;
  let mockTx: {
    auditLogEntry: { create: jest.Mock };
  };

  beforeEach(() => {
    service = new AuditService();
    mockTx = {
      auditLogEntry: { create: jest.fn().mockResolvedValue({ id: "audit-1" }) },
    };
  });

  it("creates an audit log entry with all required fields", async () => {
    await service.record(mockTx as never, {
      organizationId: "org-123",
      actorUserId: "user-456",
      action: "supplier.created",
      resourceType: "supplier",
      resourceId: "supplier-789",
      metadata: { code: "acme" },
      idempotencyRecordId: "idem-101",
    });

    expect(mockTx.auditLogEntry.create).toHaveBeenCalledWith({
      data: {
        organizationId: "org-123",
        actorUserId: "user-456",
        action: "supplier.created",
        resourceType: "supplier",
        resourceId: "supplier-789",
        metadata: { code: "acme" },
        idempotencyRecordId: "idem-101",
      },
    });
  });

  it("defaults metadata to empty object when not provided", async () => {
    await service.record(mockTx as never, {
      organizationId: "org-123",
      actorUserId: "user-456",
      action: "supplier.created",
      resourceType: "supplier",
      resourceId: "supplier-789",
    });

    expect(mockTx.auditLogEntry.create).toHaveBeenCalledWith({
      data: {
        organizationId: "org-123",
        actorUserId: "user-456",
        action: "supplier.created",
        resourceType: "supplier",
        resourceId: "supplier-789",
        metadata: {},
        idempotencyRecordId: null,
      },
    });
  });

  it("sets idempotencyRecordId to null when not provided", async () => {
    await service.record(mockTx as never, {
      organizationId: "org-123",
      actorUserId: "user-456",
      action: "supplier.created",
      resourceType: "supplier",
      resourceId: "supplier-789",
    });

    // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
    const call = mockTx.auditLogEntry.create.mock.calls[0];
    expect(call).toBeDefined();
    // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
    expect(call![0].data.idempotencyRecordId).toBeNull();
  });
});
