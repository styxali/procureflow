import { Test, TestingModule } from "@nestjs/testing";
import { AuthorizationModule } from "./authorization.module.js";
import { OrganizationAuthorizationService } from "./application/organization-authorization.service.js";
import { DATABASE_CLIENT } from "../database/database.tokens.js";

describe("AuthorizationModule", () => {
  let moduleRef: TestingModule;

  beforeEach(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [AuthorizationModule],
    })
      .overrideProvider(DATABASE_CLIENT)
      .useValue({})
      .compile();
  });

  it("provides OrganizationAuthorizationService", () => {
    const service = moduleRef.get<OrganizationAuthorizationService>(
      OrganizationAuthorizationService,
    );
    expect(service).toBeDefined();
    expect(service).toBeInstanceOf(OrganizationAuthorizationService);
  });
});
