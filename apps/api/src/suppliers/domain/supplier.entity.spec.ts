import { Supplier } from "./supplier.entity.js";
import { SupplierCodeConflictError } from "./supplier-code-conflict.error.js";
import { InvalidSupplierCursorError } from "./invalid-supplier-cursor.error.js";
import { OrganizationAccessDeniedError } from "./organization-access-denied.error.js";

describe("Supplier Domain Model", () => {
  it("instantiates a Supplier entity correctly", () => {
    const now = new Date();
    const supplier = new Supplier({
      id: "0191eb5a-3c22-7901-8fb5-03716d123456",
      organizationId: "0191eb5a-3c22-7901-8fb5-03716d654321",
      code: "acme-industrial",
      name: "ACME Industrial",
      version: 1,
      createdAt: now,
      updatedAt: now,
    });

    expect(supplier.id).toBe("0191eb5a-3c22-7901-8fb5-03716d123456");
    expect(supplier.organizationId).toBe("0191eb5a-3c22-7901-8fb5-03716d654321");
    expect(supplier.code).toBe("acme-industrial");
    expect(supplier.name).toBe("ACME Industrial");
    expect(supplier.version).toBe(1);
    expect(supplier.createdAt).toBe(now);
    expect(supplier.updatedAt).toBe(now);
  });

  it("instantiates SupplierCodeConflictError with code property", () => {
    const error = new SupplierCodeConflictError("acme-industrial");
    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(SupplierCodeConflictError);
    expect(error.name).toBe("SupplierCodeConflictError");
    expect(error.code).toBe("acme-industrial");
    expect(error.message).toContain("acme-industrial");
  });

  it("instantiates InvalidSupplierCursorError", () => {
    const error = new InvalidSupplierCursorError();
    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(InvalidSupplierCursorError);
    expect(error.name).toBe("InvalidSupplierCursorError");
    expect(error.message).toBe("Invalid supplier cursor.");

    const customError = new InvalidSupplierCursorError("Custom cursor error");
    expect(customError.message).toBe("Custom cursor error");
  });

  it("instantiates OrganizationAccessDeniedError", () => {
    const error = new OrganizationAccessDeniedError();
    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(OrganizationAccessDeniedError);
    expect(error.name).toBe("OrganizationAccessDeniedError");
    expect(error.message).toBe("Organization not found.");

    const customError = new OrganizationAccessDeniedError("Custom not found");
    expect(customError.message).toBe("Custom not found");
  });
});
