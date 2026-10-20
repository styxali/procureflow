import { Test, TestingModule } from "@nestjs/testing";
import { CreateSupplierService } from "./create-supplier.service.js";
import { SUPPLIER_REPOSITORY, type SupplierRepository } from "./supplier.repository.js";
import { Supplier } from "../domain/supplier.entity.js";
import { AuthenticatedPrincipal } from "../../auth/authenticated-principal.js";

describe("CreateSupplierService", () => {
  let service: CreateSupplierService;
  let mockRepository: jest.Mocked<SupplierRepository>;

  let mockCreate: jest.Mock;
  let mockList: jest.Mock;
  let mockUpdate: jest.Mock;

  const mockPrincipal = new AuthenticatedPrincipal({
    authIssuer: "https://auth.example.com",
    authSubject: "user-123",
  });

  beforeEach(async () => {
    mockCreate = jest.fn();
    mockList = jest.fn();
    mockUpdate = jest.fn();
    mockRepository = {
      create: mockCreate,
      update: mockUpdate,
      list: mockList,
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CreateSupplierService,
        {
          provide: SUPPLIER_REPOSITORY,
          useValue: mockRepository,
        },
      ],
    }).compile();

    service = module.get<CreateSupplierService>(CreateSupplierService);
  });

  it("delegates supplier creation to the supplier repository", async () => {
    const expectedSupplier = new Supplier({
      id: "0191eb5a-3c22-7901-8fb5-03716d123456",
      organizationId: "0191eb5a-3c22-7901-8fb5-03716d654321",
      code: "acme-industrial",
      name: "ACME Industrial",
      version: 1,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    mockCreate.mockResolvedValue(expectedSupplier);

    const result = await service.execute(
      {
        organizationId: "0191eb5a-3c22-7901-8fb5-03716d654321",
        code: "acme-industrial",
        name: "ACME Industrial",
        idempotencyKey: "550e8400-e29b-41d4-a716-446655440000",
      },
      mockPrincipal,
    );

    expect(result).toBe(expectedSupplier);
    expect(mockCreate).toHaveBeenCalledWith(
      {
        organizationId: "0191eb5a-3c22-7901-8fb5-03716d654321",
        code: "acme-industrial",
        name: "ACME Industrial",
        idempotencyKey: "550e8400-e29b-41d4-a716-446655440000",
      },
      mockPrincipal,
    );
  });
});
