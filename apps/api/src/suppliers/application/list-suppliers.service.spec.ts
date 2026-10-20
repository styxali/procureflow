import { Test, TestingModule } from "@nestjs/testing";
import { ListSuppliersService } from "./list-suppliers.service.js";
import {
  SUPPLIER_REPOSITORY,
  type SupplierRepository,
  type ListSuppliersResult,
} from "./supplier.repository.js";
import { Supplier } from "../domain/supplier.entity.js";
import { AuthenticatedPrincipal } from "../../auth/authenticated-principal.js";

describe("ListSuppliersService", () => {
  let service: ListSuppliersService;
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
        ListSuppliersService,
        {
          provide: SUPPLIER_REPOSITORY,
          useValue: mockRepository,
        },
      ],
    }).compile();

    service = module.get<ListSuppliersService>(ListSuppliersService);
  });

  it("delegates supplier listing to the supplier repository", async () => {
    const expectedResult: ListSuppliersResult = {
      items: [
        new Supplier({
          id: "0191eb5a-3c22-7901-8fb5-03716d123456",
          organizationId: "0191eb5a-3c22-7901-8fb5-03716d654321",
          code: "acme-industrial",
          name: "ACME Industrial",
          version: 1,
          createdAt: new Date(),
          updatedAt: new Date(),
        }),
      ],
      hasMore: false,
      nextCursorCode: null,
    };

    mockList.mockResolvedValue(expectedResult);

    const result = await service.execute(
      {
        organizationId: "0191eb5a-3c22-7901-8fb5-03716d654321",
        limit: 20,
      },
      mockPrincipal,
    );

    expect(result).toBe(expectedResult);
    expect(mockList).toHaveBeenCalledWith(
      {
        organizationId: "0191eb5a-3c22-7901-8fb5-03716d654321",
        limit: 20,
      },
      mockPrincipal,
    );
  });
});
