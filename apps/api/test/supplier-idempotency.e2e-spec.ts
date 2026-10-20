// ==============================================================================
// PF-12 Supplier Idempotency & Audit E2E Integration Suite
// Proves end-to-end idempotency and audit behavior with real OIDC tokens,
// PostgreSQL 18 RLS, atomic transactions, and comprehensive edge cases.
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

describe("PF-12 Supplier Idempotency & Audit E2E Proof", () => {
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
  const keyId = "test-key-idempotency";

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
      .withPassword("idempotency_bootstrap_pass")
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
      sub: "auth0|alice-idempotency-owner",
      aud: oidcAudience,
      exp: Math.floor(Date.now() / 1000) + 3600,
      email: "alice-idem@example.com",
      name: "Alice Idempotency Owner",
      preferred_username: "alice-idem",
    });

    bobToken = mintToken({
      iss: oidcIssuer,
      sub: "auth0|bob-idempotency-owner",
      aud: oidcAudience,
      exp: Math.floor(Date.now() / 1000) + 3600,
      email: "bob-idem@example.com",
      name: "Bob Idempotency Owner",
      preferred_username: "bob-idem",
    });

    charlieToken = mintToken({
      iss: oidcIssuer,
      sub: "auth0|charlie-idempotency-member",
      aud: oidcAudience,
      exp: Math.floor(Date.now() / 1000) + 3600,
      email: "charlie-idem@example.com",
      name: "Charlie Idempotency Member",
      preferred_username: "charlie-idem",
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

  describe("A. Idempotency-Key Validation Fast Rejections", () => {
    beforeAll(async () => {
      // Provision Organization A for Alice
      const resA = await request(httpServer)
        .post("/v1/organizations")
        .set("Authorization", `Bearer ${aliceToken}`)
        .send({ slug: "org-a-idem", name: "Organization A Idempotency" });

      orgAId = (resA.body as OrgResponseBody).id;
    });

    it("1. rejects request with missing Idempotency-Key header → 400", async () => {
      const res = await request(httpServer)
        .post(`/v1/organizations/${orgAId}/suppliers`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .send({ code: "no-key", name: "No Key" });

      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        statusCode: 400,
        error: "Bad Request",
        message: "Idempotency-Key header is required.",
      });
    });

    it("2. rejects request with empty/whitespace Idempotency-Key → 400", async () => {
      const res = await request(httpServer)
        .post(`/v1/organizations/${orgAId}/suppliers`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .set("Idempotency-Key", "   ")
        .send({ code: "empty-key", name: "Empty Key" });

      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        statusCode: 400,
        error: "Bad Request",
        message: "Idempotency-Key header is required.",
      });
    });

    it("3. rejects request with malformed Idempotency-Key (not UUID) → 400", async () => {
      const res = await request(httpServer)
        .post(`/v1/organizations/${orgAId}/suppliers`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .set("Idempotency-Key", "not-a-uuid")
        .send({ code: "malformed", name: "Malformed" });

      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        statusCode: 400,
        error: "Bad Request",
        message: "Idempotency-Key header must be a valid UUIDv4.",
      });
    });

    it("4. rejects request with non-v4 UUID (v7) Idempotency-Key → 400", async () => {
      // UUIDv7 has version nibble '7'
      const uuidV7 = "0191eb5a-3c22-7901-8fb5-03716d123456";

      const res = await request(httpServer)
        .post(`/v1/organizations/${orgAId}/suppliers`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .set("Idempotency-Key", uuidV7)
        .send({ code: "v7-key", name: "V7 Key" });

      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        statusCode: 400,
        error: "Bad Request",
        message: "Idempotency-Key header must be a valid UUIDv4.",
      });
    });

    it("5. rejects request with non-v4 UUID (v1) Idempotency-Key → 400", async () => {
      // UUIDv1 has version nibble '1'
      const uuidV1 = "550e8400-e29b-11d4-a716-446655440000";

      const res = await request(httpServer)
        .post(`/v1/organizations/${orgAId}/suppliers`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .set("Idempotency-Key", uuidV1)
        .send({ code: "v1-key", name: "V1 Key" });

      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        statusCode: 400,
        error: "Bad Request",
        message: "Idempotency-Key header must be a valid UUIDv4.",
      });
    });

    it("6. accepts valid UUIDv4 Idempotency-Key and creates supplier → 201", async () => {
      const validV4 = crypto.randomUUID(); // Node.js generates v4

      const res = await request(httpServer)
        .post(`/v1/organizations/${orgAId}/suppliers`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .set("Idempotency-Key", validV4)
        .send({ code: "valid-v4", name: "Valid V4" });

      expect(res.status).toBe(201);
      const body = res.body as SupplierResponseBody;
      expect(body.code).toBe("valid-v4");
      expect(body.name).toBe("Valid V4");
    });
  });

  describe("B. Exact Replay: Same Key + Same Request → Identical Response", () => {
    it("7. first request creates supplier; second identical request replays exact 201 with same supplier ID", async () => {
      const idempotencyKey = crypto.randomUUID();

      // First request: creates supplier
      const res1 = await request(httpServer)
        .post(`/v1/organizations/${orgAId}/suppliers`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .set("Idempotency-Key", idempotencyKey)
        .send({ code: "exact-replay", name: "Exact Replay Supplier" });

      expect(res1.status).toBe(201);
      const body1 = res1.body as SupplierResponseBody;
      expect(body1.code).toBe("exact-replay");
      expect(body1.organizationId).toBe(orgAId);
      const supplierId1 = body1.id;

      // Verify only 1 supplier row exists
      const count1 = await adminPrisma.prisma.supplier.count({
        where: { organizationId: orgAId, code: "exact-replay" },
      });
      expect(count1).toBe(1);

      // Verify idempotency record is COMPLETED
      const idempotencyRecords1 = await adminPrisma.prisma.idempotencyRecord.findMany({
        where: { organizationId: orgAId, operation: "supplier.create.v1" },
      });
      expect(idempotencyRecords1.length).toBeGreaterThanOrEqual(1);
      const matchingRecord1 = idempotencyRecords1.find((r) => r.status === "COMPLETED");
      expect(matchingRecord1).toBeDefined();
      expect(matchingRecord1!.responseStatusCode).toBe(201);

      // Verify exactly 1 audit log entry
      const auditLogs1 = await adminPrisma.prisma.auditLogEntry.findMany({
        where: { organizationId: orgAId, resourceType: "supplier", resourceId: supplierId1 },
      });
      expect(auditLogs1.length).toBe(1);
      expect(auditLogs1[0]!.action).toBe("supplier.created");

      // Second request: EXACT SAME key, code, name → should replay
      const res2 = await request(httpServer)
        .post(`/v1/organizations/${orgAId}/suppliers`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .set("Idempotency-Key", idempotencyKey)
        .send({ code: "exact-replay", name: "Exact Replay Supplier" });

      expect(res2.status).toBe(201);
      const body2 = res2.body as SupplierResponseBody;

      // Verify EXACT same response body
      expect(body2).toEqual(body1);
      expect(body2.id).toBe(supplierId1);

      // Verify STILL only 1 supplier row (no duplicate)
      const count2 = await adminPrisma.prisma.supplier.count({
        where: { organizationId: orgAId, code: "exact-replay" },
      });
      expect(count2).toBe(1);

      // Verify STILL only 1 audit log entry (replay did not create new audit)
      const auditLogs2 = await adminPrisma.prisma.auditLogEntry.findMany({
        where: { organizationId: orgAId, resourceType: "supplier", resourceId: supplierId1 },
      });
      expect(auditLogs2.length).toBe(1);

      // Verify idempotency record still COMPLETED (no status change)
      const idempotencyRecords2 = await adminPrisma.prisma.idempotencyRecord.findMany({
        where: { organizationId: orgAId, operation: "supplier.create.v1", status: "COMPLETED" },
      });
      expect(idempotencyRecords2.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe("C. Concurrent Identical Requests → Race-Free Single Mutation", () => {
    it("8. two concurrent requests with same key → both return 201, identical bodies, one mutation, one audit", async () => {
      const idempotencyKey = crypto.randomUUID();

      // Fire both requests concurrently
      const [res1, res2] = await Promise.all([
        request(httpServer)
          .post(`/v1/organizations/${orgAId}/suppliers`)
          .set("Authorization", `Bearer ${aliceToken}`)
          .set("Idempotency-Key", idempotencyKey)
          .send({ code: "concurrent-test", name: "Concurrent Test" }),
        request(httpServer)
          .post(`/v1/organizations/${orgAId}/suppliers`)
          .set("Authorization", `Bearer ${aliceToken}`)
          .set("Idempotency-Key", idempotencyKey)
          .send({ code: "concurrent-test", name: "Concurrent Test" }),
      ]);

      // Both should succeed with 201
      expect(res1.status).toBe(201);
      expect(res2.status).toBe(201);

      const body1 = res1.body as SupplierResponseBody;
      const body2 = res2.body as SupplierResponseBody;

      // Both should return IDENTICAL response (same supplier ID)
      expect(body1).toEqual(body2);
      expect(body1.id).toBe(body2.id);
      expect(body1.code).toBe("concurrent-test");

      // Verify only 1 supplier row created
      const supplierCount = await adminPrisma.prisma.supplier.count({
        where: { organizationId: orgAId, code: "concurrent-test" },
      });
      expect(supplierCount).toBe(1);

      // Verify only 1 audit log entry
      const auditCount = await adminPrisma.prisma.auditLogEntry.count({
        where: {
          organizationId: orgAId,
          resourceType: "supplier",
          resourceId: body1.id,
        },
      });
      expect(auditCount).toBe(1);
    });
  });

  describe("D. Fingerprint Conflict: Same Key + Different Request → 409", () => {
    it("9. same key with changed request body (different name) → 409 Conflict", async () => {
      const idempotencyKey = crypto.randomUUID();

      // First request: create supplier
      const res1 = await request(httpServer)
        .post(`/v1/organizations/${orgAId}/suppliers`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .set("Idempotency-Key", idempotencyKey)
        .send({ code: "fingerprint-test", name: "Original Name" });

      expect(res1.status).toBe(201);
      const body1 = res1.body as SupplierResponseBody;
      expect(body1.name).toBe("Original Name");

      // Second request: SAME key, SAME code, DIFFERENT name → 409
      const res2 = await request(httpServer)
        .post(`/v1/organizations/${orgAId}/suppliers`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .set("Idempotency-Key", idempotencyKey)
        .send({ code: "fingerprint-test", name: "Changed Name" });

      expect(res2.status).toBe(409);
      expect(res2.body).toEqual({
        statusCode: 409,
        error: "Conflict",
        message: "Idempotency key was already used for a different request.",
      });

      // Verify still only 1 supplier (no second creation)
      const count = await adminPrisma.prisma.supplier.count({
        where: { organizationId: orgAId, code: "fingerprint-test" },
      });
      expect(count).toBe(1);
    });

    it("10. same key with changed request body (different code) → 409 Conflict", async () => {
      const idempotencyKey = crypto.randomUUID();

      // First request
      const res1 = await request(httpServer)
        .post(`/v1/organizations/${orgAId}/suppliers`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .set("Idempotency-Key", idempotencyKey)
        .send({ code: "code-original", name: "Same Name" });

      expect(res1.status).toBe(201);

      // Second request: SAME key, DIFFERENT code → 409
      const res2 = await request(httpServer)
        .post(`/v1/organizations/${orgAId}/suppliers`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .set("Idempotency-Key", idempotencyKey)
        .send({ code: "code-changed", name: "Same Name" });

      expect(res2.status).toBe(409);
      expect(res2.body).toEqual({
        statusCode: 409,
        error: "Conflict",
        message: "Idempotency key was already used for a different request.",
      });
    });
  });

  describe("E. Failed Business Write Rollback: No Poisoned Key", () => {
    it("11. request that violates supplier code uniqueness rolls back idempotency claim", async () => {
      const key1 = crypto.randomUUID();
      const key2 = crypto.randomUUID();

      // First request: create supplier with code "rollback-test"
      const res1 = await request(httpServer)
        .post(`/v1/organizations/${orgAId}/suppliers`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .set("Idempotency-Key", key1)
        .send({ code: "rollback-test", name: "First Supplier" });

      expect(res1.status).toBe(201);

      // Second request: DIFFERENT key, SAME code → should fail with 409 supplier conflict
      const res2 = await request(httpServer)
        .post(`/v1/organizations/${orgAId}/suppliers`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .set("Idempotency-Key", key2)
        .send({ code: "rollback-test", name: "Second Supplier" });

      expect(res2.status).toBe(409);
      expect(res2.body).toEqual({
        statusCode: 409,
        error: "Conflict",
        message: "Supplier code already exists.",
      });

      // Verify key2 did NOT poison the idempotency table (rollback occurred)
      const idempotencyRecords = await adminPrisma.prisma.idempotencyRecord.findMany({
        where: { organizationId: orgAId, operation: "supplier.create.v1" },
      });

      // Should not have a COMPLETED or IN_PROGRESS record for key2
      const key2Hash = crypto.createHash("sha256").update(key2).digest("hex");
      const key2Record = idempotencyRecords.find((r) => r.keyHash === key2Hash);
      expect(key2Record).toBeUndefined();

      // Third request: retry with key2 and DIFFERENT code → should succeed
      const res3 = await request(httpServer)
        .post(`/v1/organizations/${orgAId}/suppliers`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .set("Idempotency-Key", key2)
        .send({ code: "rollback-test-retry", name: "Retry Supplier" });

      expect(res3.status).toBe(201);
      const body3 = res3.body as SupplierResponseBody;
      expect(body3.code).toBe("rollback-test-retry");
    });
  });

  describe("F. Cross-Organization Isolation: Same Key in Different Org", () => {
    beforeAll(async () => {
      // Provision Organization B for Bob
      const resB = await request(httpServer)
        .post("/v1/organizations")
        .set("Authorization", `Bearer ${bobToken}`)
        .send({ slug: "org-b-idem", name: "Organization B Idempotency" });

      orgBId = (resB.body as OrgResponseBody).id;
    });

    it("12. same idempotency key can be used independently in different organizations", async () => {
      const sharedKey = crypto.randomUUID();

      // Alice in Org A
      const res1 = await request(httpServer)
        .post(`/v1/organizations/${orgAId}/suppliers`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .set("Idempotency-Key", sharedKey)
        .send({ code: "shared-key-a", name: "Org A Supplier" });

      expect(res1.status).toBe(201);
      const body1 = res1.body as SupplierResponseBody;
      expect(body1.organizationId).toBe(orgAId);
      expect(body1.code).toBe("shared-key-a");

      // Bob in Org B with SAME key → should succeed independently
      const res2 = await request(httpServer)
        .post(`/v1/organizations/${orgBId}/suppliers`)
        .set("Authorization", `Bearer ${bobToken}`)
        .set("Idempotency-Key", sharedKey)
        .send({ code: "shared-key-b", name: "Org B Supplier" });

      expect(res2.status).toBe(201);
      const body2 = res2.body as SupplierResponseBody;
      expect(body2.organizationId).toBe(orgBId);
      expect(body2.code).toBe("shared-key-b");

      // Verify different supplier IDs
      expect(body1.id).not.toBe(body2.id);

      // Verify 2 separate idempotency records (one per org)
      const idempotencyRecordsA = await adminPrisma.prisma.idempotencyRecord.count({
        where: { organizationId: orgAId, operation: "supplier.create.v1" },
      });
      const idempotencyRecordsB = await adminPrisma.prisma.idempotencyRecord.count({
        where: { organizationId: orgBId, operation: "supplier.create.v1" },
      });
      expect(idempotencyRecordsA).toBeGreaterThanOrEqual(1);
      expect(idempotencyRecordsB).toBeGreaterThanOrEqual(1);
    });
  });

  describe("G. Supplier Uniqueness vs Idempotency: Different Key + Same Body", () => {
    it("13. different key with identical supplier code → 409 business uniqueness conflict (not idempotency conflict)", async () => {
      const key1 = crypto.randomUUID();
      const key2 = crypto.randomUUID();

      // First request with key1
      const res1 = await request(httpServer)
        .post(`/v1/organizations/${orgAId}/suppliers`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .set("Idempotency-Key", key1)
        .send({ code: "unique-test", name: "Unique Test" });

      expect(res1.status).toBe(201);

      // Second request with DIFFERENT key2, SAME code → business conflict
      const res2 = await request(httpServer)
        .post(`/v1/organizations/${orgAId}/suppliers`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .set("Idempotency-Key", key2)
        .send({ code: "unique-test", name: "Unique Test" });

      expect(res2.status).toBe(409);
      expect(res2.body).toEqual({
        statusCode: 409,
        error: "Conflict",
        message: "Supplier code already exists.",
      });

      // Verify still only 1 supplier
      const count = await adminPrisma.prisma.supplier.count({
        where: { organizationId: orgAId, code: "unique-test" },
      });
      expect(count).toBe(1);
    });
  });

  describe("H. Expired Key Reclaim: 24-Hour Window Enforcement", () => {
    it("14. expired idempotency key allows reclaim via supersession without deleting historical execution", async () => {
      const idempotencyKey = crypto.randomUUID();

      // First request: create supplier
      const res1 = await request(httpServer)
        .post(`/v1/organizations/${orgAId}/suppliers`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .set("Idempotency-Key", idempotencyKey)
        .send({ code: "expiry-test", name: "Original Expiry Supplier" });

      expect(res1.status).toBe(201);
      const body1 = res1.body as SupplierResponseBody;
      const supplierId1 = body1.id;

      // Verify initial audit log entry exists
      const auditLogs1 = await adminPrisma.prisma.auditLogEntry.findMany({
        where: { organizationId: orgAId, resourceType: "supplier", resourceId: supplierId1 },
      });
      expect(auditLogs1.length).toBe(1);
      const originalAuditId = auditLogs1[0]!.id;
      const originalIdempotencyRecordId = auditLogs1[0]!.idempotencyRecordId;
      expect(originalIdempotencyRecordId).not.toBeNull();

      // Verify initial idempotency execution exists
      const oldExecution = await adminPrisma.prisma.idempotencyRecord.findUnique({
        where: { id: originalIdempotencyRecordId! },
      });
      expect(oldExecution).not.toBeNull();
      expect(oldExecution!.status).toBe("COMPLETED");
      expect(oldExecution!.responseBody).toEqual(body1);
      expect(oldExecution!.supersededAt).toBeNull(); // Not yet superseded

      // Simulate expiry by manually updating expires_at to past
      const keyHash = crypto.createHash("sha256").update(idempotencyKey).digest("hex");
      await adminPrisma.prisma.$executeRaw`
        UPDATE idempotency_records
        SET expires_at = CURRENT_TIMESTAMP - INTERVAL '1 hour'
        WHERE organization_id = ${orgAId}::UUID
          AND operation = 'supplier.create.v1'
          AND key_hash = ${keyHash}
      `;

      // Second request with SAME key but DIFFERENT body (after expiry)
      const res2 = await request(httpServer)
        .post(`/v1/organizations/${orgAId}/suppliers`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .set("Idempotency-Key", idempotencyKey)
        .send({ code: "expiry-test-2", name: "Reclaimed Expiry Supplier" });

      expect(res2.status).toBe(201);
      const body2 = res2.body as SupplierResponseBody;
      expect(body2.code).toBe("expiry-test-2");
      expect(body2.id).not.toBe(supplierId1); // New supplier created

      // Verify 2 supplier rows now exist
      const supplierCount = await adminPrisma.prisma.supplier.count({
        where: { organizationId: orgAId, code: { in: ["expiry-test", "expiry-test-2"] } },
      });
      expect(supplierCount).toBe(2);

      // PROOF 1: OLD execution still exists (not deleted)
      const oldExecutionAfter = await adminPrisma.prisma.idempotencyRecord.findUnique({
        where: { id: originalIdempotencyRecordId! },
      });
      expect(oldExecutionAfter).not.toBeNull();
      expect(oldExecutionAfter!.id).toBe(originalIdempotencyRecordId);

      // PROOF 2: OLD execution marked as superseded
      expect(oldExecutionAfter!.supersededAt).not.toBeNull();
      expect(oldExecutionAfter!.supersededById).not.toBeNull();

      // PROOF 3: OLD execution preserves original fingerprint, response, and resource ID
      expect(oldExecutionAfter!.status).toBe("COMPLETED");
      expect(oldExecutionAfter!.responseBody).toEqual(body1); // Original response unchanged
      expect(oldExecutionAfter!.requestFingerprint).toBe(oldExecution!.requestFingerprint); // Original fingerprint

      // PROOF 4: OLD audit entry unchanged and still references original execution
      const historicalAudit = await adminPrisma.prisma.auditLogEntry.findUnique({
        where: { id: originalAuditId },
      });
      expect(historicalAudit).not.toBeNull();
      expect(historicalAudit!.idempotencyRecordId).toBe(originalIdempotencyRecordId); // Still references old execution
      expect(historicalAudit!.resourceId).toBe(supplierId1); // Still references original resource

      // PROOF 5: NEW audit entry for second supplier references NEW execution
      const newAudit = await adminPrisma.prisma.auditLogEntry.findMany({
        where: { organizationId: orgAId, resourceType: "supplier", resourceId: body2.id },
      });
      expect(newAudit.length).toBe(1);
      expect(newAudit[0]!.idempotencyRecordId).not.toBeNull();
      expect(newAudit[0]!.idempotencyRecordId).not.toBe(originalIdempotencyRecordId); // Different execution

      // PROOF 6: NEW execution has different ID
      const newExecutionId = newAudit[0]!.idempotencyRecordId!;
      const newExecution = await adminPrisma.prisma.idempotencyRecord.findUnique({
        where: { id: newExecutionId },
      });
      expect(newExecution).not.toBeNull();
      expect(newExecution!.id).not.toBe(originalIdempotencyRecordId);
      expect(newExecution!.status).toBe("COMPLETED");
      expect(newExecution!.supersededAt).toBeNull(); // New execution not superseded

      // PROOF 7: Old execution's supersededById points to new execution
      expect(oldExecutionAfter!.supersededById).toBe(newExecutionId);

      // PROOF 8: Exactly ONE non-superseded execution exists for this scoped key
      const nonSupersededExecutions = await adminPrisma.prisma.idempotencyRecord.findMany({
        where: {
          organizationId: orgAId,
          operation: "supplier.create.v1",
          keyHash,
          supersededAt: null,
        },
      });
      expect(nonSupersededExecutions.length).toBe(1);
      expect(nonSupersededExecutions[0]!.id).toBe(newExecutionId);

      // PROOF 9: Both executions exist in total (old + new)
      const allExecutions = await adminPrisma.prisma.idempotencyRecord.findMany({
        where: {
          organizationId: orgAId,
          operation: "supplier.create.v1",
          keyHash,
        },
        orderBy: { createdAt: "asc" },
      });
      expect(allExecutions.length).toBe(2);
      expect(allExecutions[0]!.id).toBe(originalIdempotencyRecordId); // Old
      expect(allExecutions[0]!.supersededAt).not.toBeNull();
      expect(allExecutions[1]!.id).toBe(newExecutionId); // New
      expect(allExecutions[1]!.supersededAt).toBeNull();
    });
  });

  describe("I. Authorization on Replay: MEMBER Cannot Replay OWNER's Success", () => {
    beforeAll(async () => {
      // Provision Charlie as MEMBER of Org A
      const charlieUser = await adminPrisma.prisma.user.create({
        data: {
          authIssuer: oidcIssuer,
          authSubject: "auth0|charlie-idempotency-member",
          email: "charlie-idem@example.com",
          displayName: "Charlie Idempotency Member",
        },
      });

      await adminPrisma.prisma.organizationMembership.create({
        data: {
          organizationId: orgAId,
          userId: charlieUser.id,
          role: "MEMBER",
        },
      });
    });

    it("15. Alice (OWNER) creates supplier; Charlie (MEMBER) attempts replay with same key → 403", async () => {
      const idempotencyKey = crypto.randomUUID();

      // Alice creates supplier
      const res1 = await request(httpServer)
        .post(`/v1/organizations/${orgAId}/suppliers`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .set("Idempotency-Key", idempotencyKey)
        .send({ code: "auth-replay-test", name: "Auth Replay Test" });

      expect(res1.status).toBe(201);

      // Charlie attempts to replay with SAME key (different actor) → should fail authorization
      // Idempotency keys are scoped per (org, actor, operation), so Charlie's request
      // is actually a NEW key in Charlie's scope. But Charlie lacks SupplierCreate permission.
      const res2 = await request(httpServer)
        .post(`/v1/organizations/${orgAId}/suppliers`)
        .set("Authorization", `Bearer ${charlieToken}`)
        .set("Idempotency-Key", idempotencyKey)
        .send({ code: "auth-replay-test", name: "Auth Replay Test" });

      expect(res2.status).toBe(403);
      expect(res2.body).toEqual({
        statusCode: 403,
        error: "Forbidden",
        message: "Insufficient organization permission.",
      });

      // Verify still only 1 supplier (Charlie did not create)
      const count = await adminPrisma.prisma.supplier.count({
        where: { organizationId: orgAId, code: "auth-replay-test" },
      });
      expect(count).toBe(1);
    });
  });

  describe("J. RLS and Privilege Enforcement", () => {
    it("16. verifies idempotency_records table has RLS enabled and forced", async () => {
      const client = new PgClient({ connectionString: adminUri });
      await client.connect();
      try {
        const res = await client.query(`
          SELECT relrowsecurity, relforcerowsecurity
          FROM pg_class
          WHERE relname = 'idempotency_records';
        `);

        expect(res.rows.length).toBe(1);
        const row = res.rows[0] as { relrowsecurity: boolean; relforcerowsecurity: boolean };
        expect(row.relrowsecurity).toBe(true);
        expect(row.relforcerowsecurity).toBe(true);
      } finally {
        await client.end();
      }
    });

    it("17. verifies audit_log_entries table has RLS enabled and forced", async () => {
      const client = new PgClient({ connectionString: adminUri });
      await client.connect();
      try {
        const res = await client.query(`
          SELECT relrowsecurity, relforcerowsecurity
          FROM pg_class
          WHERE relname = 'audit_log_entries';
        `);

        expect(res.rows.length).toBe(1);
        const row = res.rows[0] as { relrowsecurity: boolean; relforcerowsecurity: boolean };
        expect(row.relrowsecurity).toBe(true);
        expect(row.relforcerowsecurity).toBe(true);
      } finally {
        await client.end();
      }
    });

    it("18. verifies procureflow_app has SELECT/INSERT/UPDATE and NO DELETE on idempotency_records", async () => {
      const client = new PgClient({ connectionString: adminUri });
      await client.connect();
      try {
        const res = await client.query(`
          SELECT privilege_type
          FROM information_schema.role_table_grants
          WHERE grantee = 'procureflow_app'
            AND table_schema = 'public'
            AND table_name = 'idempotency_records';
        `);

        const privileges = res.rows.map((r) => (r as { privilege_type: string }).privilege_type);
        expect(privileges).toContain("SELECT");
        expect(privileges).toContain("INSERT");
        expect(privileges).toContain("UPDATE");
        expect(privileges).not.toContain("DELETE");
      } finally {
        await client.end();
      }
    });

    it("19. verifies procureflow_app has only SELECT, INSERT on audit_log_entries (append-only)", async () => {
      const client = new PgClient({ connectionString: adminUri });
      await client.connect();
      try {
        const res = await client.query(`
          SELECT privilege_type
          FROM information_schema.role_table_grants
          WHERE grantee = 'procureflow_app'
            AND table_schema = 'public'
            AND table_name = 'audit_log_entries';
        `);

        const privileges = res.rows.map((r) => (r as { privilege_type: string }).privilege_type);
        expect(privileges).toContain("SELECT");
        expect(privileges).toContain("INSERT");
        // UPDATE and DELETE must be explicitly revoked
        expect(privileges).not.toContain("UPDATE");
        expect(privileges).not.toContain("DELETE");
      } finally {
        await client.end();
      }
    });

    it("20. direct query via procureflow_app outside tenant transaction returns zero idempotency rows", async () => {
      const records = await appClient.prisma.idempotencyRecord.findMany();
      expect(records).toEqual([]);
    });

    it("21. direct query via procureflow_app outside tenant transaction returns zero audit rows", async () => {
      const records = await appClient.prisma.auditLogEntry.findMany();
      expect(records).toEqual([]);
    });
  });
});
