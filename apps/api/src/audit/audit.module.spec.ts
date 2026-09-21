// ==============================================================================
// AuditModule Unit Tests
// ==============================================================================

import { Test, TestingModule } from "@nestjs/testing";
import { AuditModule } from "./audit.module.js";
import { AuditService } from "./application/audit.service.js";

describe("AuditModule", () => {
  let module: TestingModule;

  beforeEach(async () => {
    module = await Test.createTestingModule({
      imports: [AuditModule],
    }).compile();
  });

  it("provides AuditService", () => {
    const service = module.get<AuditService>(AuditService);
    expect(service).toBeInstanceOf(AuditService);
  });
});
