// ==============================================================================
// IdempotencyModule Unit Tests
// ==============================================================================

import { Test, TestingModule } from "@nestjs/testing";
import { IdempotencyModule } from "./idempotency.module.js";
import { IdempotencyService } from "./application/idempotency.service.js";

describe("IdempotencyModule", () => {
  let module: TestingModule;

  beforeEach(async () => {
    module = await Test.createTestingModule({
      imports: [IdempotencyModule],
    }).compile();
  });

  it("provides IdempotencyService", () => {
    const service = module.get<IdempotencyService>(IdempotencyService);
    expect(service).toBeInstanceOf(IdempotencyService);
  });
});
