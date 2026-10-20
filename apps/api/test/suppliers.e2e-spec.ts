// ==============================================================================
// PF-10 Authenticated Tenant Supplier APIs E2E Integration Suite
// Proves end-to-end supplier creation and listing with real OIDC tokens,
// TenantAccessService resolution, PostgreSQL 18 RLS, deterministic pagination,
// UUIDv7 route validation, and anti-enumeration 404 security boundaries.
// ==============================================================================

import crypto from "node:crypto";
import http, { type Server as HttpServer } from "node:http";
import type { AddressInfo } from "node:net";
import * as path from "node:path";
import { execSync } from "node:child_process";
import { type INestApplication } from "@nestjs/common";
import { Test, type TestingModule } from "@nestjs/testing";
import { createDatabaseClient, type DatabaseClient } from "@procureflow/database";
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import jwt from "jsonwebtoken";
import request from "supertest";
import pg from "pg";
import { AppModule } from "../src/app.module.js";
import { configureApplication } from "../src/configure-application.js";
import { DATABASE_CONFIG } from "../src/database/database.tokens.js";
import { OIDC_CONFIGURATION } from "../src/auth/auth.tokens.js";
import { encodeSupplierCursor } from "../src/suppliers/infrastructure/supplier-cursor.codec.js";

const { Client: PgClient } = pg;

interface OrgResponseBody {
  id: string;
}

interface SupplierResponseBody {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

interface ListSuppliersResponseBody {
  items: SupplierResponseBody[];
  pageInfo: {
    nextCursor: string | null;
  };
}

describe("PF-10 Authenticated Tenant Supplier APIs E2E Proof", () => {
  let container: StartedPostgreSqlContainer;
  let adminUri: string;
  let migratorUri: string;
  let appUri: string;
  let adminPrisma: DatabaseClient;
  let appClient: DatabaseClient;
  let app: INestApplication;
  let httpServer: HttpServer;

  // Ephemeral RSA Keypair and JWKS HTTP server
  let privateKey: crypto.KeyObject;
  let publicKey: crypto.KeyObject;
  let jwksServer: HttpServer;
  let jwksUrl: string;
  const oidcIssuer = "https://auth.procureflow.local/realms/procureflow";
  const oidcAudience = "procureflow-api";
  const keyId = "test-key-supplier";

  // Helper to mint signed tokens
  function mintToken(
    claims: Record<string, unknown>,
    options: {
      signKey?: crypto.KeyObject | string;
      algorithm?: jwt.Algorithm;
      kid?: string;
    } = {},
  ): string {
    const header: Record<string, unknown> = {
      alg: options.algorithm ?? "RS256",
      typ: "JWT",
      kid: options.kid ?? keyId,
    };

    return jwt.sign(claims, (options.signKey ?? privateKey) as jwt.Secret, {
      algorithm: options.algorithm ?? "RS256",
      header: header as unknown as jwt.JwtHeader,
    });
  }

  let aliceToken: string;
  let bobToken: string;
  let charlieToken: string;

  beforeAll(async () => {
    // 1. Generate ephemeral RSA keypair
    const keys = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
    privateKey = keys.privateKey;
    publicKey = keys.publicKey;

    const jwk = publicKey.export({ format: "jwk" }) as Record<string, unknown>;
    jwk.kid = keyId;
    jwk.use = "sig";
    jwk.alg = "RS256";

    // 2. Start ephemeral JWKS HTTP server
    jwksServer = http.createServer((req, res) => {
      if (req.url === "/certs" || req.url === "/.well-known/jwks.json") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ keys: [jwk] }));
      } else {
        res.writeHead(404);
        res.end();
      }
    });

    await new Promise<void>((resolve) => {
      jwksServer.listen(0, "127.0.0.1", () => resolve());
    });

    const port = (jwksServer.address() as AddressInfo).port;
    jwksUrl = `http://127.0.0.1:${port}/certs`;

    // 3. Start PostgreSQL 18 test container
    container = await new PostgreSqlContainer("postgres:18.6-bookworm")
      .withDatabase("procureflow")
      .withUsername("postgres")
      .withPassword("supplier_bootstrap_pass")
      .start();

    adminUri = container.getConnectionUri();
    const pgHost = container.getHost();
    const pgPort = container.getPort();

    // 4. Initialize ProcureFlow roles via bootstrap superuser
    const adminClient = new PgClient({ connectionString: adminUri });
    await adminClient.connect();
    try {
      await adminClient.query(`
        DO $$
        BEGIN
          IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'procureflow_owner') THEN
            CREATE ROLE procureflow_owner NOLOGIN;
          END IF;
          IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'procureflow_migrator') THEN
            CREATE ROLE procureflow_migrator WITH LOGIN PASSWORD 'migrator_pass_123';
          END IF;
          IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'procureflow_app') THEN
            CREATE ROLE procureflow_app WITH LOGIN PASSWORD 'app_pass_123'
              NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
          END IF;
        END
        $$;

        GRANT procureflow_owner TO procureflow_migrator;
        ALTER SCHEMA public OWNER TO procureflow_owner;

        REVOKE ALL ON SCHEMA public FROM PUBLIC;
        REVOKE CREATE ON SCHEMA public FROM PUBLIC;

        GRANT USAGE, CREATE ON SCHEMA public TO procureflow_owner;
        GRANT USAGE, CREATE ON SCHEMA public TO procureflow_migrator;
        GRANT USAGE ON SCHEMA public TO procureflow_app;

        ALTER DEFAULT PRIVILEGES FOR ROLE procureflow_owner IN SCHEMA public
          GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO procureflow_app;
        ALTER DEFAULT PRIVILEGES FOR ROLE procureflow_owner IN SCHEMA public
          GRANT USAGE, SELECT ON SEQUENCES TO procureflow_app;

        ALTER DEFAULT PRIVILEGES FOR ROLE procureflow_migrator IN SCHEMA public
          GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO procureflow_app;
        ALTER DEFAULT PRIVILEGES FOR ROLE procureflow_migrator IN SCHEMA public
          GRANT USAGE, SELECT ON SEQUENCES TO procureflow_app;
      `);
    } finally {
      await adminClient.end();
    }

    migratorUri = `postgresql://procureflow_migrator:migrator_pass_123@${pgHost}:${pgPort}/procureflow`;
    appUri = `postgresql://procureflow_app:app_pass_123@${pgHost}:${pgPort}/procureflow`;

    // Safe pre-migration target verification (no secrets printed)
    const migratorClient = new PgClient({ connectionString: migratorUri });
    await migratorClient.connect();
    try {
      const target = await migratorClient.query<{
        current_database: string;
        current_user: string;
        server_port: number;
      }>(`
        SELECT
          current_database() AS current_database,
          current_user AS current_user,
          inet_server_port() AS server_port
      `);

      const row = target.rows[0];
      expect(row).toBeDefined();
      expect(row!.current_database).toBe("procureflow");
      expect(row!.current_user).toBe("procureflow_migrator");
      expect(Number(row!.server_port)).toBe(5432);
    } finally {
      await migratorClient.end();
    }

    // 5. Deploy all committed migrations via direct migrator connection
    const dbPkgRoot = path.resolve(__dirname, "../../../packages/database");
    execSync("pnpm prisma migrate deploy", {
      cwd: dbPkgRoot,
      env: {
        ...process.env,
        DIRECT_DATABASE_URL: migratorUri,
      },
      stdio: "pipe",
    });

    appClient = createDatabaseClient({ connectionString: appUri });
    adminPrisma = createDatabaseClient({ connectionString: adminUri });

    // 6. Bootstrap Nest application
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(DATABASE_CONFIG)
      .useValue({ databaseUrl: appUri })
      .overrideProvider(OIDC_CONFIGURATION)
      .useValue({
        issuer: oidcIssuer,
        audience: oidcAudience,
        jwksUrl,
      })
      .compile();

    app = moduleFixture.createNestApplication();
    configureApplication(app);
    await app.init();

    httpServer = app.getHttpServer() as HttpServer;

    // 7. Mint tokens for Alice, Bob, and Charlie
    aliceToken = mintToken({
      iss: oidcIssuer,
      sub: "auth0|alice-supplier-owner",
      aud: oidcAudience,
      exp: Math.floor(Date.now() / 1000) + 3600,
      email: "alice@example.com",
      name: "Alice Owner",
      preferred_username: "alice",
    });

    bobToken = mintToken({
      iss: oidcIssuer,
      sub: "auth0|bob-supplier-owner",
      aud: oidcAudience,
      exp: Math.floor(Date.now() / 1000) + 3600,
      email: "bob@example.com",
      name: "Bob Owner",
      preferred_username: "bob",
    });

    charlieToken = mintToken({
      iss: oidcIssuer,
      sub: "auth0|charlie-supplier-member",
      aud: oidcAudience,
      exp: Math.floor(Date.now() / 1000) + 3600,
      email: "charlie@example.com",
      name: "Charlie Member",
      preferred_username: "charlie",
    });
  }, 180000);

  afterAll(async () => {
    if (app) {
      await app.close();
    }
    if (appClient) {
      await appClient.close();
    }
    if (adminPrisma) {
      await adminPrisma.close();
    }
    if (jwksServer) {
      await new Promise<void>((resolve) => jwksServer.close(() => resolve()));
    }
    if (container) {
      await container.stop();
    }
  }, 60000);

  let orgAId: string;
  let orgBId: string;

  describe("A. Fast Rejections & Authentication Guard Proofs", () => {
    it("1. rejects request missing Authorization header with 401", async () => {
      const res = await request(httpServer)
        .post("/v1/organizations/0191eb5a-3c22-7901-8fb5-03716d123456/suppliers")
        .send({ code: "acme", name: "ACME" });

      expect(res.status).toBe(401);
    });

    it("2. rejects token with mismatched issuer with 401", async () => {
      const badToken = mintToken({
        iss: "https://imposter.example.com",
        sub: "user-1",
        aud: oidcAudience,
        exp: Math.floor(Date.now() / 1000) + 3600,
      });

      const res = await request(httpServer)
        .post("/v1/organizations/0191eb5a-3c22-7901-8fb5-03716d123456/suppliers")
        .set("Authorization", `Bearer ${badToken}`)
        .send({ code: "acme", name: "ACME" });

      expect(res.status).toBe(401);
    });

    it("3. rejects token with mismatched audience with 401", async () => {
      const badToken = mintToken({
        iss: oidcIssuer,
        sub: "user-1",
        aud: "wrong-audience",
        exp: Math.floor(Date.now() / 1000) + 3600,
      });

      const res = await request(httpServer)
        .post("/v1/organizations/0191eb5a-3c22-7901-8fb5-03716d123456/suppliers")
        .set("Authorization", `Bearer ${badToken}`)
        .send({ code: "acme", name: "ACME" });

      expect(res.status).toBe(401);
    });

    it("4. rejects expired token with 401", async () => {
      const expiredToken = mintToken({
        iss: oidcIssuer,
        sub: "user-1",
        aud: oidcAudience,
        exp: Math.floor(Date.now() / 1000) - 60,
      });

      const res = await request(httpServer)
        .post("/v1/organizations/0191eb5a-3c22-7901-8fb5-03716d123456/suppliers")
        .set("Authorization", `Bearer ${expiredToken}`)
        .send({ code: "acme", name: "ACME" });

      expect(res.status).toBe(401);
    });

    it("5. rejects malformed organization UUID route parameter with 400", async () => {
      const res = await request(httpServer)
        .post("/v1/organizations/not-a-valid-uuid/suppliers")
        .set("Authorization", `Bearer ${aliceToken}`)
        .send({ code: "acme", name: "ACME" });

      expect(res.status).toBe(400);
    });

    it("6. rejects invalid supplier code formats with 400", async () => {
      const invalidCodes = [
        "ACME", // uppercase
        "-acme", // leading hyphen
        "acme-", // trailing hyphen
        "acme--industrial", // consecutive hyphens
        "a", // 1 character
        "contains spaces", // spaces
        "a".repeat(64), // 64 chars
      ];

      for (const code of invalidCodes) {
        const res = await request(httpServer)
          .post("/v1/organizations/0191eb5a-3c22-7901-8fb5-03716d123456/suppliers")
          .set("Authorization", `Bearer ${aliceToken}`)
          .send({ code, name: "Valid Name" });

        expect(res.status).toBe(400);
      }
    });

    it("7. rejects whitespace-only or too short supplier names with 400", async () => {
      const invalidNames = ["", "   ", "a", "  a  "];
      for (const name of invalidNames) {
        const res = await request(httpServer)
          .post("/v1/organizations/0191eb5a-3c22-7901-8fb5-03716d123456/suppliers")
          .set("Authorization", `Bearer ${aliceToken}`)
          .send({ code: "acme", name });

        expect(res.status).toBe(400);
      }
    });

    it("8. rejects unknown body properties with 400", async () => {
      const res = await request(httpServer)
        .post("/v1/organizations/0191eb5a-3c22-7901-8fb5-03716d123456/suppliers")
        .set("Authorization", `Bearer ${aliceToken}`)
        .send({ code: "acme", name: "ACME", unknownProperty: "forbidden" });

      expect(res.status).toBe(400);
    });

    it("9. rejects unknown query properties on list with 400", async () => {
      const res = await request(httpServer)
        .get("/v1/organizations/0191eb5a-3c22-7901-8fb5-03716d123456/suppliers?extra=evil")
        .set("Authorization", `Bearer ${aliceToken}`);

      expect(res.status).toBe(400);
    });

    it("10. rejects limit 0, negative limits, and limits > 100 with 400", async () => {
      for (const limit of [0, -1, 101, "abc"]) {
        const res = await request(httpServer)
          .get(`/v1/organizations/0191eb5a-3c22-7901-8fb5-03716d123456/suppliers?limit=${limit}`)
          .set("Authorization", `Bearer ${aliceToken}`);

        expect(res.status).toBe(400);
      }
    });

    it("11. rejects malformed pagination cursor with 400 'Invalid supplier cursor.'", async () => {
      const res = await request(httpServer)
        .get(
          "/v1/organizations/0191eb5a-3c22-7901-8fb5-03716d123456/suppliers?cursor=malformed_cursor!",
        )
        .set("Authorization", `Bearer ${aliceToken}`);

      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        statusCode: 400,
        error: "Bad Request",
        message: "Invalid supplier cursor.",
      });
    });
  });

  describe("B. Multi-Tenant Provisioning, Creation & Isolation Proofs", () => {
    it("12. Alice creates Organization A and receives native UUIDv7 ID", async () => {
      const res = await request(httpServer)
        .post("/v1/organizations")
        .set("Authorization", `Bearer ${aliceToken}`)
        .send({ slug: "org-a-suppliers", name: "Organization A" });

      expect(res.status).toBe(201);
      const body = res.body as OrgResponseBody;
      orgAId = body.id;
      expect(typeof orgAId).toBe("string");
      expect(orgAId.length).toBe(36);
    });

    it("13. Bob creates Organization B and receives native UUIDv7 ID", async () => {
      const res = await request(httpServer)
        .post("/v1/organizations")
        .set("Authorization", `Bearer ${bobToken}`)
        .send({ slug: "org-b-suppliers", name: "Organization B" });

      expect(res.status).toBe(201);
      const body = res.body as OrgResponseBody;
      orgBId = body.id;
      expect(typeof orgBId).toBe("string");
      expect(orgBId.length).toBe(36);
    });

    it("14. Alice successfully creates Supplier 'acme-industrial' in Organization A", async () => {
      const res = await request(httpServer)
        .post(`/v1/organizations/${orgAId}/suppliers`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .set("Idempotency-Key", crypto.randomUUID())
        .send({ code: "acme-industrial", name: "ACME Industrial Corp" });

      expect(res.status).toBe(201);
      const body = res.body as SupplierResponseBody;
      expect(body).toMatchObject({
        organizationId: orgAId,
        code: "acme-industrial",
        name: "ACME Industrial Corp",
      });
      expect(typeof body.id).toBe("string");
      expect(body.id.length).toBe(36);

      // Verify ISO timestamp format
      expect(new Date(body.createdAt).toISOString()).toBe(body.createdAt);
      expect(new Date(body.updatedAt).toISOString()).toBe(body.updatedAt);
    });

    it("15. Bob can ALSO create Supplier with SAME code 'acme-industrial' in Organization B", async () => {
      const res = await request(httpServer)
        .post(`/v1/organizations/${orgBId}/suppliers`)
        .set("Authorization", `Bearer ${bobToken}`)
        .set("Idempotency-Key", crypto.randomUUID())
        .send({ code: "acme-industrial", name: "Bob's ACME Subsidiary" });

      expect(res.status).toBe(201);
      const body = res.body as SupplierResponseBody;
      expect(body.organizationId).toBe(orgBId);
      expect(body.code).toBe("acme-industrial");
      expect(body.name).toBe("Bob's ACME Subsidiary");
    });

    it("16. Alice duplicate Supplier code in Organization A returns 409 Conflict", async () => {
      const res = await request(httpServer)
        .post(`/v1/organizations/${orgAId}/suppliers`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .set("Idempotency-Key", crypto.randomUUID())
        .send({ code: "acme-industrial", name: "ACME Industrial Corp" });

      expect(res.status).toBe(409);
      expect(res.body).toEqual({
        statusCode: 409,
        error: "Conflict",
        message: "Supplier code already exists.",
      });

      // Verify only 1 row exists in Organization A
      const count = await adminPrisma.prisma.supplier.count({
        where: { organizationId: orgAId, code: "acme-industrial" },
      });
      expect(count).toBe(1);
    });

    it("17. Cross-tenant: Alice POST to Bob's Organization B returns 404", async () => {
      const res = await request(httpServer)
        .post(`/v1/organizations/${orgBId}/suppliers`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .set("Idempotency-Key", crypto.randomUUID())
        .send({ code: "cross-tenant-code", name: "Cross Tenant" });

      expect(res.status).toBe(404);
      expect(res.body).toEqual({
        statusCode: 404,
        error: "Not Found",
        message: "Organization not found.",
      });
    });

    it("18. Cross-tenant: Alice GET Bob's Organization B returns 404", async () => {
      const res = await request(httpServer)
        .get(`/v1/organizations/${orgBId}/suppliers`)
        .set("Authorization", `Bearer ${aliceToken}`);

      expect(res.status).toBe(404);
      expect(res.body).toEqual({
        statusCode: 404,
        error: "Not Found",
        message: "Organization not found.",
      });
    });

    it("19. Cross-tenant: Bob POST to Alice's Organization A returns 404", async () => {
      const res = await request(httpServer)
        .post(`/v1/organizations/${orgAId}/suppliers`)
        .set("Authorization", `Bearer ${bobToken}`)
        .set("Idempotency-Key", crypto.randomUUID())
        .send({ code: "cross-tenant-bob", name: "Cross Bob" });

      expect(res.status).toBe(404);
      expect(res.body).toEqual({
        statusCode: 404,
        error: "Not Found",
        message: "Organization not found.",
      });
    });

    it("20. Cross-tenant: Bob GET Alice's Organization A returns 404", async () => {
      const res = await request(httpServer)
        .get(`/v1/organizations/${orgAId}/suppliers`)
        .set("Authorization", `Bearer ${bobToken}`);

      expect(res.status).toBe(404);
      expect(res.body).toEqual({
        statusCode: 404,
        error: "Not Found",
        message: "Organization not found.",
      });
    });

    it("21. Missing organization returns identical 404 (no existence oracle)", async () => {
      const nonExistentOrgId = "0191eb5a-3c22-7901-8fb5-03716d000000";

      const postRes = await request(httpServer)
        .post(`/v1/organizations/${nonExistentOrgId}/suppliers`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .set("Idempotency-Key", crypto.randomUUID())
        .send({ code: "missing-org-test", name: "Missing Org" });

      expect(postRes.status).toBe(404);
      expect(postRes.body).toEqual({
        statusCode: 404,
        error: "Not Found",
        message: "Organization not found.",
      });

      const getRes = await request(httpServer)
        .get(`/v1/organizations/${nonExistentOrgId}/suppliers`)
        .set("Authorization", `Bearer ${aliceToken}`);

      expect(getRes.status).toBe(404);
      expect(getRes.body).toEqual({
        statusCode: 404,
        error: "Not Found",
        message: "Organization not found.",
      });
    });
  });

  describe("C. Role Authorization: MEMBER Can List But Cannot Create", () => {
    it("22. Charlie as MEMBER receives 403 on create, Alice as OWNER creates, and Charlie lists (200)", async () => {
      // 1. Provision Charlie as internal user and add membership to Org A
      const charlieUser = await adminPrisma.prisma.user.create({
        data: {
          authIssuer: oidcIssuer,
          authSubject: "auth0|charlie-supplier-member",
          email: "charlie@example.com",
          displayName: "Charlie Member",
        },
      });

      await adminPrisma.prisma.organizationMembership.create({
        data: {
          organizationId: orgAId,
          userId: charlieUser.id,
          role: "MEMBER",
        },
      });

      // 2. Charlie as MEMBER attempts to create supplier in Org A -> 403 Forbidden
      const memberCreateRes = await request(httpServer)
        .post(`/v1/organizations/${orgAId}/suppliers`)
        .set("Authorization", `Bearer ${charlieToken}`)
        .set("Idempotency-Key", crypto.randomUUID())
        .send({ code: "charlie-denied", name: "Charlie Denied" });

      expect(memberCreateRes.status).toBe(403);
      const memberBody = memberCreateRes.body as Record<string, unknown>;
      expect(memberBody.error).toBe("Forbidden");
      expect(memberBody.message).toBe("Insufficient organization permission.");

      // 3. Alice as OWNER creates supplier in Org A
      const createRes = await request(httpServer)
        .post(`/v1/organizations/${orgAId}/suppliers`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .set("Idempotency-Key", crypto.randomUUID())
        .send({ code: "charlie-fasteners", name: "Charlie Fasteners" });

      expect(createRes.status).toBe(201);
      const createBody = createRes.body as SupplierResponseBody;
      expect(createBody.code).toBe("charlie-fasteners");

      // 4. Charlie as MEMBER lists suppliers in Org A -> 200 OK
      const listRes = await request(httpServer)
        .get(`/v1/organizations/${orgAId}/suppliers`)
        .set("Authorization", `Bearer ${charlieToken}`);

      expect(listRes.status).toBe(200);
      const listBody = listRes.body as ListSuppliersResponseBody;
      const codes = listBody.items.map((i) => i.code);
      expect(codes).toContain("acme-industrial");
      expect(codes).toContain("charlie-fasteners");
    });
  });

  describe("D. Deterministic Pagination & Cross-Org Cursor Invariant Proofs", () => {
    it("23. Seeds 25 suppliers, pages through with limit 10, verifies no overlap and null final cursor", async () => {
      // Seed 25 suppliers in Org A with codes sup-01 to sup-25
      for (let i = 1; i <= 25; i++) {
        const padded = String(i).padStart(2, "0");
        await adminPrisma.prisma.supplier.create({
          data: {
            organizationId: orgAId,
            code: `sup-${padded}`,
            name: `Supplier ${padded}`,
          },
        });
      }

      // Page 1: limit 10
      const page1Res = await request(httpServer)
        .get(`/v1/organizations/${orgAId}/suppliers?limit=10`)
        .set("Authorization", `Bearer ${aliceToken}`);

      expect(page1Res.status).toBe(200);
      const page1Body = page1Res.body as ListSuppliersResponseBody;
      expect(page1Body.items.length).toBe(10);
      expect(page1Body.pageInfo.nextCursor).toBeDefined();
      expect(typeof page1Body.pageInfo.nextCursor).toBe("string");

      const page1Codes = page1Body.items.map((i) => i.code);
      // Verify deterministic code ASC order
      const sortedPage1 = [...page1Codes].sort();
      expect(page1Codes).toEqual(sortedPage1);

      // Page 2: using cursor from page 1
      const cursor1 = page1Body.pageInfo.nextCursor;
      const page2Res = await request(httpServer)
        .get(`/v1/organizations/${orgAId}/suppliers?limit=10&cursor=${cursor1}`)
        .set("Authorization", `Bearer ${aliceToken}`);

      expect(page2Res.status).toBe(200);
      const page2Body = page2Res.body as ListSuppliersResponseBody;
      expect(page2Body.items.length).toBe(10);
      const page2Codes = page2Body.items.map((i) => i.code);
      expect(page2Codes).toEqual([...page2Codes].sort());

      // Verify no overlap between page 1 and page 2
      for (const code of page1Codes) {
        expect(page2Codes).not.toContain(code);
      }

      // Page 3: using cursor from page 2
      const cursor2 = page2Body.pageInfo.nextCursor;
      const page3Res = await request(httpServer)
        .get(`/v1/organizations/${orgAId}/suppliers?limit=10&cursor=${cursor2}`)
        .set("Authorization", `Bearer ${aliceToken}`);

      expect(page3Res.status).toBe(200);
      // Remaining rows: suppliers created so far in orgA:
      // acme-industrial, charlie-fasteners, + 25 sup-* = 27 total
      // But we also created: valid-v4, idem-smoke, conflict-test (from smoke tests) = 30 total
      // Page 1: 10, Page 2: 10, Page 3: 10 remaining
      const page3Body = page3Res.body as ListSuppliersResponseBody;
      expect(page3Body.items.length).toBeGreaterThanOrEqual(5);
      expect(page3Body.pageInfo.nextCursor).toBeNull();
    });

    it("24. Cross-organization cursor from Org A is rejected when sent to Org B with 400", async () => {
      // Encode a valid cursor for Organization A
      const cursorA = encodeSupplierCursor({
        version: 1,
        organizationId: orgAId,
        code: "acme-industrial",
      });

      // Bob attempts to use Org A's cursor on Org B
      const res = await request(httpServer)
        .get(`/v1/organizations/${orgBId}/suppliers?cursor=${cursorA}`)
        .set("Authorization", `Bearer ${bobToken}`);

      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        statusCode: 400,
        error: "Bad Request",
        message: "Invalid supplier cursor.",
      });
    });
  });

  describe("E. PostgreSQL RLS & Connection Pool Hygiene Proofs", () => {
    it("25. verifies suppliers table has relrowsecurity = true and relforcerowsecurity = true", async () => {
      const client = new PgClient({ connectionString: adminUri });
      await client.connect();
      try {
        const res = await client.query(`
          SELECT relrowsecurity, relforcerowsecurity
          FROM pg_class
          WHERE relname = 'suppliers';
        `);

        expect(res.rows.length).toBe(1);
        const row = res.rows[0] as { relrowsecurity: boolean; relforcerowsecurity: boolean };
        expect(row.relrowsecurity).toBe(true);
        expect(row.relforcerowsecurity).toBe(true);
      } finally {
        await client.end();
      }
    });

    it("26. direct query via procureflow_app outside tenant transaction returns zero rows", async () => {
      // Direct raw query through appClient without setting app.current_organization_id
      const suppliers = await appClient.prisma.supplier.findMany();
      expect(suppliers).toEqual([]);
    });

    it("27. verifies transaction-local settings do not leak across pooled connections", async () => {
      const client = new PgClient({ connectionString: appUri });
      await client.connect();
      try {
        const orgSetting = await client.query(
          "SELECT NULLIF(current_setting('app.current_organization_id', true), '') AS org;",
        );
        const orgRow = orgSetting.rows[0] as { org: string | null };
        expect(orgRow.org).toBeNull();

        const userSetting = await client.query(
          "SELECT NULLIF(current_setting('app.current_user_id', true), '') AS usr;",
        );
        const usrRow = userSetting.rows[0] as { usr: string | null };
        expect(usrRow.usr).toBeNull();
      } finally {
        await client.end();
      }
    });
  });

  describe("F. PF-12 Idempotency & Audit Integration Smoke Test", () => {
    it("28. creates supplier with idempotency key, verifies exact replay, and confirms DB audit trail", async () => {
      const idempotencyKey = crypto.randomUUID();

      // First request: create supplier with idempotency key
      const res1 = await request(httpServer)
        .post(`/v1/organizations/${orgAId}/suppliers`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .set("Idempotency-Key", idempotencyKey)
        .send({ code: "idem-smoke", name: "Idempotency Smoke Test" });

      expect(res1.status).toBe(201);
      const body1 = res1.body as SupplierResponseBody;
      expect(body1.code).toBe("idem-smoke");
      expect(body1.name).toBe("Idempotency Smoke Test");
      expect(body1.organizationId).toBe(orgAId);
      const supplierId = body1.id;

      // Second request: EXACT same key and payload → should replay
      const res2 = await request(httpServer)
        .post(`/v1/organizations/${orgAId}/suppliers`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .set("Idempotency-Key", idempotencyKey)
        .send({ code: "idem-smoke", name: "Idempotency Smoke Test" });

      expect(res2.status).toBe(201);
      const body2 = res2.body as SupplierResponseBody;

      // Verify EXACT same response (replay)
      expect(body2).toEqual(body1);
      expect(body2.id).toBe(supplierId);

      // Verify only 1 supplier row exists in DB
      const supplierCount = await adminPrisma.prisma.supplier.count({
        where: { organizationId: orgAId, code: "idem-smoke" },
      });
      expect(supplierCount).toBe(1);

      // Verify idempotency record is COMPLETED
      const idempotencyRecords = await adminPrisma.prisma.idempotencyRecord.findMany({
        where: {
          organizationId: orgAId,
          operation: "supplier.create.v1",
          status: "COMPLETED",
        },
      });
      expect(idempotencyRecords.length).toBeGreaterThanOrEqual(1);

      const matchingRecord = idempotencyRecords.find(
        (r) => r.responseStatusCode === 201 && r.responseBody !== null,
      );
      expect(matchingRecord).toBeDefined();
      expect(matchingRecord!.responseStatusCode).toBe(201);

      // Verify exactly 1 audit log entry for this supplier
      const auditLogs = await adminPrisma.prisma.auditLogEntry.findMany({
        where: {
          organizationId: orgAId,
          resourceType: "supplier",
          resourceId: supplierId,
          action: "supplier.created",
        },
      });
      expect(auditLogs.length).toBe(1);
      expect(auditLogs[0]!.actorUserId).toBeDefined();
      expect(auditLogs[0]!.idempotencyRecordId).toBeDefined();
      expect(auditLogs[0]!.metadata).toMatchObject({
        code: "idem-smoke",
        name: "Idempotency Smoke Test",
      });
    });

    it("29. rejects missing Idempotency-Key header on create with 400", async () => {
      const res = await request(httpServer)
        .post(`/v1/organizations/${orgAId}/suppliers`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .send({ code: "no-idem-key", name: "No Idempotency Key" });

      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        statusCode: 400,
        error: "Bad Request",
        message: "Idempotency-Key header is required.",
      });
    });

    it("30. rejects changed request with same idempotency key with 409", async () => {
      const idempotencyKey = crypto.randomUUID();

      // First request
      const res1 = await request(httpServer)
        .post(`/v1/organizations/${orgAId}/suppliers`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .set("Idempotency-Key", idempotencyKey)
        .send({ code: "conflict-test", name: "Original Name" });

      expect(res1.status).toBe(201);

      // Second request: SAME key, DIFFERENT payload → 409
      const res2 = await request(httpServer)
        .post(`/v1/organizations/${orgAId}/suppliers`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .set("Idempotency-Key", idempotencyKey)
        .send({ code: "conflict-test", name: "Changed Name" });

      expect(res2.status).toBe(409);
      expect(res2.body).toEqual({
        statusCode: 409,
        error: "Conflict",
        message: "Idempotency key was already used for a different request.",
      });
    });
  });

  describe("G. PF-13 Supplier PATCH Contract", () => {
    beforeAll(async () => {
      if (!orgAId) {
        const createOrgRes = await request(httpServer)
          .post("/v1/organizations")
          .set("Authorization", `Bearer ${aliceToken}`)
          .send({ slug: `pf13-org-a-${Date.now()}`, name: "PF-13 Org A" });

        expect(createOrgRes.status).toBe(201);
        orgAId = (createOrgRes.body as OrgResponseBody).id;
      }

      if (!orgBId) {
        const createOrgRes = await request(httpServer)
          .post("/v1/organizations")
          .set("Authorization", `Bearer ${bobToken}`)
          .send({ slug: `pf13-org-b-${Date.now()}`, name: "PF-13 Org B" });

        expect(createOrgRes.status).toBe(201);
        orgBId = (createOrgRes.body as OrgResponseBody).id;
      }
    });

    async function createSupplierForPatch(
      code: string,
      name: string,
    ): Promise<SupplierResponseBody> {
      const createRes = await request(httpServer)
        .post(`/v1/organizations/${orgAId}/suppliers`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .set("Idempotency-Key", crypto.randomUUID())
        .send({ code, name });

      expect(createRes.status).toBe(201);
      return createRes.body as SupplierResponseBody;
    }

    async function patchSupplier(params: {
      supplierId: string;
      ifMatch: string;
      idempotencyKey: string;
      body: Record<string, unknown>;
    }) {
      return request(httpServer)
        .patch(`/v1/organizations/${orgAId}/suppliers/${params.supplierId}`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .set("If-Match", params.ifMatch)
        .set("Idempotency-Key", params.idempotencyKey)
        .send(params.body);
    }

    function keyHash(idempotencyKey: string): string {
      return crypto.createHash("sha256").update(idempotencyKey).digest("hex");
    }

    async function ensureCharlieMemberInOrgA(): Promise<void> {
      const charlieUser = await adminPrisma.prisma.user.upsert({
        where: {
          authIssuer_authSubject: {
            authIssuer: oidcIssuer,
            authSubject: "auth0|charlie-supplier-member",
          },
        },
        update: {},
        create: {
          authIssuer: oidcIssuer,
          authSubject: "auth0|charlie-supplier-member",
          email: "charlie@example.com",
          displayName: "Charlie Member",
        },
      });

      await adminPrisma.prisma.organizationMembership.upsert({
        where: {
          organizationId_userId: {
            organizationId: orgAId,
            userId: charlieUser.id,
          },
        },
        update: { role: "MEMBER" },
        create: {
          organizationId: orgAId,
          userId: charlieUser.id,
          role: "MEMBER",
        },
      });
    }

    it('31. updates supplier with quoted If-Match and returns version=2 with ETag="2"', async () => {
      const supplier = await createSupplierForPatch("pf13-patch-ok", "PF-13 Patch Ready");

      const patchRes = await request(httpServer)
        .patch(`/v1/organizations/${orgAId}/suppliers/${supplier.id}`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .set("If-Match", '"1"')
        .set("Idempotency-Key", crypto.randomUUID())
        .send({ name: "PF-13 Patched" });

      expect(patchRes.status).toBe(200);
      const body = patchRes.body as SupplierResponseBody;
      expect(body.id).toBe(supplier.id);
      expect(body.organizationId).toBe(orgAId);
      expect(body.name).toBe("PF-13 Patched");
      expect(body.version).toBe(2);
      expect(patchRes.headers["etag"]).toBe('"2"');
    });

    it("32. returns 428 when If-Match is missing", async () => {
      const supplier = await createSupplierForPatch(
        "pf13-ifmatch-missing",
        "PF-13 Missing If-Match",
      );

      const patchRes = await request(httpServer)
        .patch(`/v1/organizations/${orgAId}/suppliers/${supplier.id}`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .set("Idempotency-Key", crypto.randomUUID())
        .send({ name: "Should Fail" });

      expect(patchRes.status).toBe(428);
    });

    it("33. returns 400 when If-Match is malformed", async () => {
      const supplier = await createSupplierForPatch(
        "pf13-ifmatch-malformed",
        "PF-13 Malformed If-Match",
      );

      const patchRes = await request(httpServer)
        .patch(`/v1/organizations/${orgAId}/suppliers/${supplier.id}`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .set("If-Match", '"abc"')
        .set("Idempotency-Key", crypto.randomUUID())
        .send({ name: "Should Fail" });

      expect(patchRes.status).toBe(400);
    });

    it("34. returns 400 when If-Match is weak ETag", async () => {
      const supplier = await createSupplierForPatch("pf13-ifmatch-weak", "PF-13 Weak If-Match");

      const patchRes = await request(httpServer)
        .patch(`/v1/organizations/${orgAId}/suppliers/${supplier.id}`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .set("If-Match", 'W/"1"')
        .set("Idempotency-Key", crypto.randomUUID())
        .send({ name: "Should Fail" });

      expect(patchRes.status).toBe(400);
    });

    it("35. returns 400 when If-Match is wildcard", async () => {
      const supplier = await createSupplierForPatch(
        "pf13-ifmatch-wildcard",
        "PF-13 Wildcard If-Match",
      );

      const patchRes = await request(httpServer)
        .patch(`/v1/organizations/${orgAId}/suppliers/${supplier.id}`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .set("If-Match", "*")
        .set("Idempotency-Key", crypto.randomUUID())
        .send({ name: "Should Fail" });

      expect(patchRes.status).toBe(400);
    });

    it("36. returns 400 when If-Match is unquoted", async () => {
      const supplier = await createSupplierForPatch(
        "pf13-ifmatch-unquoted",
        "PF-13 Unquoted If-Match",
      );

      const patchRes = await request(httpServer)
        .patch(`/v1/organizations/${orgAId}/suppliers/${supplier.id}`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .set("If-Match", "1")
        .set("Idempotency-Key", crypto.randomUUID())
        .send({ name: "Should Fail" });

      expect(patchRes.status).toBe(400);
    });

    it("37. exact replay returns same 200 body and same ETag with no extra mutation or audit", async () => {
      const supplier = await createSupplierForPatch("pf13-idem-replay", "PF-13 Replay Supplier");
      const idempotencyKey = crypto.randomUUID();

      const res1 = await patchSupplier({
        supplierId: supplier.id,
        ifMatch: '"1"',
        idempotencyKey,
        body: { name: "Replay Name" },
      });
      expect(res1.status).toBe(200);
      expect(res1.headers["etag"]).toBe('"2"');

      const res2 = await patchSupplier({
        supplierId: supplier.id,
        ifMatch: '"1"',
        idempotencyKey,
        body: { name: "Replay Name" },
      });
      expect(res2.status).toBe(200);
      expect(res2.headers["etag"]).toBe(res1.headers["etag"]);
      expect(res2.body).toEqual(res1.body);

      const supplierRow = await adminPrisma.prisma.supplier.findUniqueOrThrow({
        where: { id: supplier.id },
      });
      expect(supplierRow.version).toBe(2);

      const audits = await adminPrisma.prisma.auditLogEntry.findMany({
        where: {
          organizationId: orgAId,
          action: "supplier.updated",
          resourceType: "supplier",
          resourceId: supplier.id,
        },
      });
      expect(audits.length).toBe(1);
    });

    it("38. same key with different supplierId returns 409", async () => {
      const supplierA = await createSupplierForPatch("pf13-idem-scope-a", "Scope A");
      const supplierB = await createSupplierForPatch("pf13-idem-scope-b", "Scope B");
      const idempotencyKey = crypto.randomUUID();

      const res1 = await patchSupplier({
        supplierId: supplierA.id,
        ifMatch: '"1"',
        idempotencyKey,
        body: { name: "Updated A" },
      });
      expect(res1.status).toBe(200);

      const res2 = await patchSupplier({
        supplierId: supplierB.id,
        ifMatch: '"1"',
        idempotencyKey,
        body: { name: "Updated B" },
      });
      expect(res2.status).toBe(409);
    });

    it("39. same key with different expectedVersion returns 409", async () => {
      const supplier = await createSupplierForPatch("pf13-idem-ver", "Version Mismatch");
      const idempotencyKey = crypto.randomUUID();

      const res1 = await patchSupplier({
        supplierId: supplier.id,
        ifMatch: '"1"',
        idempotencyKey,
        body: { name: "Version One" },
      });
      expect(res1.status).toBe(200);

      const res2 = await patchSupplier({
        supplierId: supplier.id,
        ifMatch: '"2"',
        idempotencyKey,
        body: { name: "Version One" },
      });
      expect(res2.status).toBe(409);
    });

    it("40. same key with changed patch returns 409", async () => {
      const supplier = await createSupplierForPatch("pf13-idem-patch", "Patch Mismatch");
      const idempotencyKey = crypto.randomUUID();

      const res1 = await patchSupplier({
        supplierId: supplier.id,
        ifMatch: '"1"',
        idempotencyKey,
        body: { name: "Patch One" },
      });
      expect(res1.status).toBe(200);

      const res2 = await patchSupplier({
        supplierId: supplier.id,
        ifMatch: '"1"',
        idempotencyKey,
        body: { name: "Patch Two" },
      });
      expect(res2.status).toBe(409);
    });

    it("41. stale version returns 412, writes no update audit, and does not poison idempotency key", async () => {
      const supplier = await createSupplierForPatch("pf13-stale-rollback", "Stale Rollback");
      const idempotencyKey = crypto.randomUUID();
      const hashed = keyHash(idempotencyKey);

      const staleRes = await patchSupplier({
        supplierId: supplier.id,
        ifMatch: '"2"',
        idempotencyKey,
        body: { name: "Should Stale" },
      });
      expect(staleRes.status).toBe(412);

      const idempotencyRowsAfterFail = await adminPrisma.prisma.idempotencyRecord.findMany({
        where: {
          organizationId: orgAId,
          operation: "supplier.update.v1",
          keyHash: hashed,
        },
      });
      expect(idempotencyRowsAfterFail.length).toBe(0);

      const auditAfterFail = await adminPrisma.prisma.auditLogEntry.findMany({
        where: {
          organizationId: orgAId,
          action: "supplier.updated",
          resourceType: "supplier",
          resourceId: supplier.id,
        },
      });
      expect(auditAfterFail.length).toBe(0);

      const retryRes = await patchSupplier({
        supplierId: supplier.id,
        ifMatch: '"1"',
        idempotencyKey,
        body: { name: "Recovered" },
      });
      expect(retryRes.status).toBe(200);
      expect(retryRes.headers["etag"]).toBe('"2"');
    });

    it("42. not found returns 404 and does not poison idempotency key", async () => {
      const supplier = await createSupplierForPatch("pf13-notfound-rollback", "NotFound Rollback");
      const idempotencyKey = crypto.randomUUID();
      const hashed = keyHash(idempotencyKey);
      const missingSupplierId = crypto.randomUUID();

      const notFoundRes = await patchSupplier({
        supplierId: missingSupplierId,
        ifMatch: '"1"',
        idempotencyKey,
        body: { name: "Missing" },
      });
      expect(notFoundRes.status).toBe(404);

      const idempotencyRowsAfterFail = await adminPrisma.prisma.idempotencyRecord.findMany({
        where: {
          organizationId: orgAId,
          operation: "supplier.update.v1",
          keyHash: hashed,
        },
      });
      expect(idempotencyRowsAfterFail.length).toBe(0);

      const retryRes = await patchSupplier({
        supplierId: supplier.id,
        ifMatch: '"1"',
        idempotencyKey,
        body: { name: "Recovered NotFound" },
      });
      expect(retryRes.status).toBe(200);
    });

    it("43. code conflict returns 409, does not poison key, and successful update emits one safe audit", async () => {
      const supplierA = await createSupplierForPatch("pf13-code-conflict-a", "Code Conflict A");
      const supplierB = await createSupplierForPatch("pf13-code-conflict-b", "Code Conflict B");

      const conflictKey = crypto.randomUUID();
      const conflictHash = keyHash(conflictKey);

      const conflictRes = await patchSupplier({
        supplierId: supplierA.id,
        ifMatch: '"1"',
        idempotencyKey: conflictKey,
        body: { code: supplierB.code },
      });
      expect(conflictRes.status).toBe(409);

      const idempotencyRowsAfterFail = await adminPrisma.prisma.idempotencyRecord.findMany({
        where: {
          organizationId: orgAId,
          operation: "supplier.update.v1",
          keyHash: conflictHash,
        },
      });
      expect(idempotencyRowsAfterFail.length).toBe(0);

      const auditAfterFail = await adminPrisma.prisma.auditLogEntry.findMany({
        where: {
          organizationId: orgAId,
          action: "supplier.updated",
          resourceType: "supplier",
          resourceId: supplierA.id,
        },
      });
      expect(auditAfterFail.length).toBe(0);

      const successRes = await patchSupplier({
        supplierId: supplierA.id,
        ifMatch: '"1"',
        idempotencyKey: conflictKey,
        body: { name: "Audit Success" },
      });
      expect(successRes.status).toBe(200);

      const replayRes = await patchSupplier({
        supplierId: supplierA.id,
        ifMatch: '"1"',
        idempotencyKey: conflictKey,
        body: { name: "Audit Success" },
      });
      expect(replayRes.status).toBe(200);
      expect(replayRes.body).toEqual(successRes.body);

      const audits = await adminPrisma.prisma.auditLogEntry.findMany({
        where: {
          organizationId: orgAId,
          action: "supplier.updated",
          resourceType: "supplier",
          resourceId: supplierA.id,
        },
      });
      expect(audits.length).toBe(1);

      const metadata = audits[0]!.metadata as {
        changedFields?: unknown;
        fromVersion?: unknown;
        toVersion?: unknown;
        [key: string]: unknown;
      };
      expect(metadata).toMatchObject({
        changedFields: ["name"],
        fromVersion: 1,
        toVersion: 2,
      });

      const metadataText = JSON.stringify(metadata);
      expect(metadataText).not.toContain("Audit Success");
      expect(metadataText).not.toContain("pf13-code-conflict-a");
      expect(metadataText).not.toContain(supplierA.name);
      expect(metadataText).not.toContain(supplierA.code);
    });

    it("44. MEMBER is denied PATCH (403) and JWT role claims do not grant update authority", async () => {
      await ensureCharlieMemberInOrgA();
      const supplier = await createSupplierForPatch("pf13-member-denied", "Member Denied");

      const memberRes = await request(httpServer)
        .patch(`/v1/organizations/${orgAId}/suppliers/${supplier.id}`)
        .set("Authorization", `Bearer ${charlieToken}`)
        .set("If-Match", '"1"')
        .set("Idempotency-Key", crypto.randomUUID())
        .send({ name: "Member Attempt" });

      expect(memberRes.status).toBe(403);

      const forgedOwnerClaimToken = mintToken({
        iss: oidcIssuer,
        sub: "auth0|charlie-supplier-member",
        aud: oidcAudience,
        exp: Math.floor(Date.now() / 1000) + 3600,
        email: "charlie@example.com",
        name: "Charlie Member",
        preferred_username: "charlie",
        role: "OWNER",
        organizationRoles: {
          [orgAId]: "OWNER",
        },
      });

      const forgedRes = await request(httpServer)
        .patch(`/v1/organizations/${orgAId}/suppliers/${supplier.id}`)
        .set("Authorization", `Bearer ${forgedOwnerClaimToken}`)
        .set("If-Match", '"1"')
        .set("Idempotency-Key", crypto.randomUUID())
        .send({ name: "Forged Claim Attempt" });

      expect(forgedRes.status).toBe(403);

      const unchanged = await adminPrisma.prisma.supplier.findUniqueOrThrow({
        where: { id: supplier.id },
      });
      expect(unchanged.name).toBe("Member Denied");
      expect(unchanged.version).toBe(1);
    });

    it("45. cross-tenant PATCH is denied with 404 and does not mutate", async () => {
      const supplier = await createSupplierForPatch("pf13-cross-tenant", "Cross Tenant");

      const crossTenantRes = await request(httpServer)
        .patch(`/v1/organizations/${orgAId}/suppliers/${supplier.id}`)
        .set("Authorization", `Bearer ${bobToken}`)
        .set("If-Match", '"1"')
        .set("Idempotency-Key", crypto.randomUUID())
        .send({ name: "Bob Cross Tenant Attempt" });

      expect(crossTenantRes.status).toBe(404);

      const unchanged = await adminPrisma.prisma.supplier.findUniqueOrThrow({
        where: { id: supplier.id },
      });
      expect(unchanged.name).toBe("Cross Tenant");
      expect(unchanged.version).toBe(1);
    });

    it("46. concurrent PATCH with different keys yields {200,412} and exactly one committed update", async () => {
      const supplier = await createSupplierForPatch("pf13-race-diff-keys", "Race Base");
      const keyA = crypto.randomUUID();
      const keyB = crypto.randomUUID();

      const [resA, resB] = await Promise.all([
        patchSupplier({
          supplierId: supplier.id,
          ifMatch: '"1"',
          idempotencyKey: keyA,
          body: { name: "Race Winner Candidate A" },
        }),
        patchSupplier({
          supplierId: supplier.id,
          ifMatch: '"1"',
          idempotencyKey: keyB,
          body: { name: "Race Winner Candidate B" },
        }),
      ]);

      const statuses = [resA.status, resB.status].sort((left, right) => left - right);
      expect(statuses).toEqual([200, 412]);

      const winner = resA.status === 200 ? resA : resB;
      const loser = resA.status === 412 ? resA : resB;
      const loserKey = loser === resA ? keyA : keyB;

      expect(winner.headers["etag"]).toBe('"2"');
      expect(loser.status).toBe(412);

      const supplierRow = await adminPrisma.prisma.supplier.findUniqueOrThrow({
        where: { id: supplier.id },
      });
      expect(supplierRow.version).toBe(2);

      const audits = await adminPrisma.prisma.auditLogEntry.findMany({
        where: {
          organizationId: orgAId,
          action: "supplier.updated",
          resourceType: "supplier",
          resourceId: supplier.id,
        },
      });
      expect(audits.length).toBe(1);

      const loserRows = await adminPrisma.prisma.idempotencyRecord.findMany({
        where: {
          organizationId: orgAId,
          operation: "supplier.update.v1",
          keyHash: keyHash(loserKey),
        },
      });
      expect(loserRows.length).toBe(0);
    });

    it("47. concurrent identical PATCH with same key yields {200,200} replay with one update", async () => {
      const supplier = await createSupplierForPatch("pf13-race-same-key", "Race Same Key Base");
      const idempotencyKey = crypto.randomUUID();

      const [resA, resB] = await Promise.all([
        patchSupplier({
          supplierId: supplier.id,
          ifMatch: '"1"',
          idempotencyKey,
          body: { name: "Race Same Key Updated" },
        }),
        patchSupplier({
          supplierId: supplier.id,
          ifMatch: '"1"',
          idempotencyKey,
          body: { name: "Race Same Key Updated" },
        }),
      ]);

      expect(resA.status).toBe(200);
      expect(resB.status).toBe(200);
      expect(resA.body).toEqual(resB.body);
      expect(resA.headers["etag"]).toBe('"2"');
      expect(resB.headers["etag"]).toBe(resA.headers["etag"]);

      const supplierRow = await adminPrisma.prisma.supplier.findUniqueOrThrow({
        where: { id: supplier.id },
      });
      expect(supplierRow.version).toBe(2);

      const audits = await adminPrisma.prisma.auditLogEntry.findMany({
        where: {
          organizationId: orgAId,
          action: "supplier.updated",
          resourceType: "supplier",
          resourceId: supplier.id,
        },
      });
      expect(audits.length).toBe(1);

      const idemRows = await adminPrisma.prisma.idempotencyRecord.findMany({
        where: {
          organizationId: orgAId,
          operation: "supplier.update.v1",
          keyHash: keyHash(idempotencyKey),
          supersededAt: null,
        },
      });
      expect(idemRows.length).toBe(1);
      expect(idemRows[0]!.status).toBe("COMPLETED");
    });
  });
});
