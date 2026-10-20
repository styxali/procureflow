import { Test, TestingModule } from "@nestjs/testing";
import { UpdateSupplierService } from "./update-supplier.service.js";
import { SUPPLIER_REPOSITORY, type SupplierRepository } from "./supplier.repository.js";
import { AuthenticatedPrincipal } from "../../auth/authenticated-principal.js";

describe("UpdateSupplierService", () => {
  let service: UpdateSupplierService;
  let mockRepository: jest.Mocked<SupplierRepository>;

  let mockCreate: jest.Mock;
  let mockList: jest.Mock;
  let mockUpdate: jest.Mock;

  const mockPrincipal = new AuthenticatedPrincipal({
    authIssuer: "https://auth.example.com",
    authSubject: "user-123",
  });

  const updateParams = {
    organizationId: "0191eb5a-3c22-7901-8fb5-03716d654321",
    supplierId: "0191eb5a-3c22-7901-8fb5-03716d123456",
    expectedVersion: 1,
    idempotencyKey: "550e8400-e29b-41d4-a716-446655440000",
    name: "ACME Updated",
  };

  beforeEach(async () => {
    mockCreate = jest.fn();
    mockList = jest.fn();
    mockUpdate = jest.fn();

    mockRepository = {
      create: mockCreate,
      list: mockList,
      update: mockUpdate,
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UpdateSupplierService,
        {
          provide: SUPPLIER_REPOSITORY,
          useValue: mockRepository,
        },
      ],
    }).compile();

    service = module.get<UpdateSupplierService>(UpdateSupplierService);
  });

  it("delegates valid update params to repository", async () => {
    const expectedResult = {
      supplier: { id: updateParams.supplierId, version: 2 },
      created: false,
    };
    mockUpdate.mockResolvedValue(expectedResult);

    const result = await service.execute(updateParams, mockPrincipal);

    expect(result).toBe(expectedResult);
    expect(mockUpdate).toHaveBeenCalledWith(updateParams, mockPrincipal);
  });

  it("throws when idempotency key is missing", async () => {
    await expect(
      service.execute(
        {
          ...updateParams,
          idempotencyKey: "",
        },
        mockPrincipal,
      ),
    ).rejects.toThrow("Idempotency key is required");

    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("throws when idempotency key is not UUIDv4", async () => {
    await expect(
      service.execute(
        {
          ...updateParams,
          idempotencyKey: "550e8400-e29b-11d4-a716-446655440000",
        },
        mockPrincipal,
      ),
    ).rejects.toThrow("Idempotency key must be a valid UUIDv4");

    expect(mockUpdate).not.toHaveBeenCalled();
  });
});
