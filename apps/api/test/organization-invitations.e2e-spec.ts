// ==============================================================================
// PF-11 Organization Authorization and Membership Invitations E2E Integration Suite
// Proves end-to-end invitation creation, opaque token hash isolation, verified email
// matching, atomic single-use acceptance, race resistance, permission matrix enforcement
// (OWNER vs MEMBER on Supplier and Invitation endpoints), and RLS security boundaries.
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
  name: string;
  slug: string;
}

interface InvitationResponseBody {
  id: string;
  organizationId: string;
  invitedEmail: string;
  role: string;
  expiresAt: string;
  token: string;
}

interface AcceptResponseBody {
  organizationId: string;
  userId: string;
  role: string;
  createdAt: string;
}

interface SupplierResponseBody {
  id: string;
  organizationId: string;
  code: string;
  name: string;
}

interface SupplierListResponseBody {
  items: SupplierResponseBody[];
  nextCursor: string | null;
}

interface ErrorResponseBody {
  statusCode: number;
  error: string;
  message: string | string[];
}

interface PgClassRow {
  relname: string;
  relrowsecurity: boolean;
  relforcerowsecurity: boolean;
}

describe("PF-11 Organization Authorization & Membership Invitations E2E", () => {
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
  const keyId = "test-key-invitations";

  function mintToken(claims: Record<string, unknown>): string {
    return jwt.sign(claims, privateKey as jwt.Secret, {
      algorithm: "RS256",
      header: {
        alg: "RS256",
        typ: "JWT",
        kid: keyId,
      },
    });
  }

  let aliceToken: string;
  let bobVerifiedToken: string;
  let bobUnverifiedToken: string;
  let charlieToken: string;

  beforeAll(async () => {
    // 1. Ephemeral RSA Keypair & JWKS server
    const keys = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
    privateKey = keys.privateKey;
    publicKey = keys.publicKey;

    const jwk = publicKey.export({ format: "jwk" }) as Record<string, unknown>;
    jwk.kid = keyId;
    jwk.use = "sig";
    jwk.alg = "RS256";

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

    // 2. PostgreSQL 18 test container
    container = await new PostgreSqlContainer("postgres:18.6-bookworm")
      .withDatabase("procureflow")
      .withUsername("postgres")
      .withPassword("invitations_bootstrap_pass")
      .start();

    adminUri = container.getConnectionUri();
    const pgHost = container.getHost();
    const pgPort = container.getPort();

    // 3. Initialize ProcureFlow roles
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

    // 4. Run migrations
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

    // 5. Bootstrap Nest application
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

    // 6. Mint tokens
    aliceToken = mintToken({
      iss: oidcIssuer,
      sub: "auth0|alice-invitation-owner",
      aud: oidcAudience,
      exp: Math.floor(Date.now() / 1000) + 3600,
      email: "alice@example.com",
      email_verified: true,
      name: "Alice Owner",
    });

    bobVerifiedToken = mintToken({
      iss: oidcIssuer,
      sub: "auth0|bob-invitation-member",
      aud: oidcAudience,
      exp: Math.floor(Date.now() / 1000) + 3600,
      email: "bob@example.test",
      email_verified: true,
      name: "Bob Invitee",
    });

    bobUnverifiedToken = mintToken({
      iss: oidcIssuer,
      sub: "auth0|bob-unverified",
      aud: oidcAudience,
      exp: Math.floor(Date.now() / 1000) + 3600,
      email: "bob@example.test",
      email_verified: false,
      name: "Bob Unverified",
    });

    charlieToken = mintToken({
      iss: oidcIssuer,
      sub: "auth0|charlie-attacker",
      aud: oidcAudience,
      exp: Math.floor(Date.now() / 1000) + 3600,
      email: "charlie@example.com",
      email_verified: true,
      name: "Charlie Other",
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
    if (container) {
      await container.stop();
    }
    if (jwksServer) {
      await new Promise<void>((resolve) => jwksServer.close(() => resolve()));
    }
  });

  describe("Organization Authorization & Invitation Lifecycle", () => {
    let orgAId: string;
    let orgBId: string;
    let bobTokenSecret: string;
    let bobInvitationId: string;

    it("1. Alice creates Org A as OWNER and creates a Supplier (201)", async () => {
      const orgRes = await request(httpServer)
        .post("/v1/organizations")
        .set("Authorization", `Bearer ${aliceToken}`)
        .send({ name: "Organization Alpha", slug: "org-alpha" })
        .expect(201);

      const body = orgRes.body as OrgResponseBody;
      orgAId = body.id;
      expect(orgAId).toBeDefined();

      const supRes = await request(httpServer)
        .post(`/v1/organizations/${orgAId}/suppliers`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .set("Idempotency-Key", crypto.randomUUID())
        .send({ code: "acme-corp", name: "ACME Corp" })
        .expect(201);

      const supBody = supRes.body as SupplierResponseBody;
      expect(supBody.code).toBe("acme-corp");
      expect(supBody.organizationId).toBe(orgAId);

      // Alice lists suppliers (200)
      const listRes = await request(httpServer)
        .get(`/v1/organizations/${orgAId}/suppliers`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .expect(200);

      const listBody = listRes.body as SupplierListResponseBody;
      expect(listBody.items).toHaveLength(1);
    });

    it("2. Alice invites bob@example.test to Org A -> 201 with 43-char token and hash-only persistence", async () => {
      const invRes = await request(httpServer)
        .post(`/v1/organizations/${orgAId}/invitations`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .send({ email: "BOB@example.test" })
        .expect(201);

      const body = invRes.body as InvitationResponseBody;
      expect(body.id).toBeDefined();
      expect(body.organizationId).toBe(orgAId);
      expect(body.invitedEmail).toBe("bob@example.test");
      expect(body.role).toBe("MEMBER");
      expect(body.token).toHaveLength(43);
      expect(body.token).toMatch(/^[A-Za-z0-9_-]{43}$/);

      bobInvitationId = body.id;
      bobTokenSecret = body.token;

      // Verify DB stores SHA-256 hash ONLY, not plaintext token
      const expectedHash = crypto.createHash("sha256").update(bobTokenSecret, "utf8").digest("hex");
      expect(expectedHash).toHaveLength(64);
      expect(expectedHash).not.toBe(bobTokenSecret);

      const dbRow = await adminPrisma.prisma.organizationInvitation.findUnique({
        where: { id: bobInvitationId },
      });

      expect(dbRow).not.toBeNull();
      expect(dbRow?.tokenHash).toBe(expectedHash);
      expect(dbRow?.acceptedAt).toBeNull();
      expect(dbRow?.revokedAt).toBeNull();
      // Ensure no plaintext secret column exists on the model
      expect((dbRow as Record<string, unknown>).token).toBeUndefined();
    });

    it("3. Duplicate active invitation for same email and org returns HTTP 409", async () => {
      const conflictRes = await request(httpServer)
        .post(`/v1/organizations/${orgAId}/invitations`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .send({ email: "  bob@example.test  " })
        .expect(409);

      const conflictBody = conflictRes.body as ErrorResponseBody;
      expect(conflictBody.error).toBe("Conflict");
      expect(conflictBody.message).toContain("Active invitation already exists");
    });

    it("4. Same email can be invited to a different organization (Org B) -> 201", async () => {
      const orgBRes = await request(httpServer)
        .post("/v1/organizations")
        .set("Authorization", `Bearer ${aliceToken}`)
        .send({ name: "Organization Beta", slug: "org-beta" })
        .expect(201);

      orgBId = (orgBRes.body as OrgResponseBody).id;

      const invBRes = await request(httpServer)
        .post(`/v1/organizations/${orgBId}/invitations`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .send({ email: "bob@example.test" })
        .expect(201);

      const invBBody = invBRes.body as InvitationResponseBody;
      expect(invBBody.organizationId).toBe(orgBId);
      expect(invBBody.invitedEmail).toBe("bob@example.test");
    });

    it("5. Different verified user (Charlie) attempting to use Bob's token receives generic 404", async () => {
      const res = await request(httpServer)
        .post("/v1/organization-invitations/accept")
        .set("Authorization", `Bearer ${charlieToken}`)
        .send({ token: bobTokenSecret })
        .expect(404);

      const errRes5 = res.body as ErrorResponseBody;
      expect(errRes5.message).toBe("Organization invitation not found.");
    });

    it("6. Bob with email_verified=false receives generic 404", async () => {
      const res = await request(httpServer)
        .post("/v1/organization-invitations/accept")
        .set("Authorization", `Bearer ${bobUnverifiedToken}`)
        .send({ token: bobTokenSecret })
        .expect(404);

      const errRes6 = res.body as ErrorResponseBody;
      expect(errRes6.message).toBe("Organization invitation not found.");
    });

    it("7. Verified Bob accepts invitation -> 201 MEMBER membership created", async () => {
      const res = await request(httpServer)
        .post("/v1/organization-invitations/accept")
        .set("Authorization", `Bearer ${bobVerifiedToken}`)
        .send({ token: bobTokenSecret })
        .expect(201);

      const body = res.body as AcceptResponseBody;
      expect(body.organizationId).toBe(orgAId);
      expect(body.userId).toBeDefined();
      expect(body.role).toBe("MEMBER");
      expect(body.createdAt).toBeDefined();

      // Check invitation updated in DB
      const dbInv = await adminPrisma.prisma.organizationInvitation.findUnique({
        where: { id: bobInvitationId },
      });
      expect(dbInv?.acceptedAt).not.toBeNull();
      expect(dbInv?.acceptedByUserId).toBe(body.userId);
    });

    it("8. Replay of accepted token returns generic 404", async () => {
      const res = await request(httpServer)
        .post("/v1/organization-invitations/accept")
        .set("Authorization", `Bearer ${bobVerifiedToken}`)
        .send({ token: bobTokenSecret })
        .expect(404);

      const errRes8 = res.body as ErrorResponseBody;
      expect(errRes8.message).toBe("Organization invitation not found.");
    });

    it("9. Concurrent acceptance drill: exactly one 201 and one 404", async () => {
      // Create fresh invitation for concurrent acceptance test
      const freshInvRes = await request(httpServer)
        .post(`/v1/organizations/${orgAId}/invitations`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .send({ email: "bob-concurrent@example.test" })
        .expect(201);

      const freshInvBody = freshInvRes.body as InvitationResponseBody;
      const freshToken = freshInvBody.token;

      const concurrentUserToken = mintToken({
        iss: oidcIssuer,
        sub: "auth0|bob-concurrent",
        aud: oidcAudience,
        exp: Math.floor(Date.now() / 1000) + 3600,
        email: "bob-concurrent@example.test",
        email_verified: true,
        name: "Bob Concurrent",
      });

      const [res1, res2] = await Promise.all([
        request(httpServer)
          .post("/v1/organization-invitations/accept")
          .set("Authorization", `Bearer ${concurrentUserToken}`)
          .send({ token: freshToken }),
        request(httpServer)
          .post("/v1/organization-invitations/accept")
          .set("Authorization", `Bearer ${concurrentUserToken}`)
          .send({ token: freshToken }),
      ]);

      const statuses = [res1.status, res2.status].sort((a, b) => a - b);
      expect(statuses).toEqual([201, 404]);

      // Exactly 1 accepted invitation and 1 membership in DB
      const acceptedInvs = await adminPrisma.prisma.organizationInvitation.findMany({
        where: {
          organizationId: orgAId,
          invitedEmail: "bob-concurrent@example.test",
          acceptedAt: { not: null },
        },
      });
      expect(acceptedInvs).toHaveLength(1);
    });

    it("10. Expired active invitation is revoked and replaced when new invitation is created", async () => {
      // Manually set an expired active invitation in DB
      const pastTime = new Date(Date.now() - 3600 * 1000);
      const expiredHash = crypto
        .createHash("sha256")
        .update("expired-token-123", "utf8")
        .digest("hex");
      const expiredEmail = "replace-me@example.test";

      const aliceUser = await adminPrisma.prisma.user.findFirstOrThrow({
        where: { authSubject: "auth0|alice-invitation-owner" },
      });

      const oldInv = await adminPrisma.prisma.organizationInvitation.create({
        data: {
          organizationId: orgAId,
          invitedEmail: expiredEmail,
          role: "MEMBER",
          tokenHash: expiredHash,
          createdByUserId: aliceUser.id,
          expiresAt: pastTime,
        },
      });

      // Now Alice invites the same email -> should succeed with 201 by revoking the expired one
      const newInvRes = await request(httpServer)
        .post(`/v1/organizations/${orgAId}/invitations`)
        .set("Authorization", `Bearer ${aliceToken}`)
        .send({ email: expiredEmail })
        .expect(201);

      const newInvBody = newInvRes.body as InvitationResponseBody;
      expect(newInvBody.invitedEmail).toBe(expiredEmail);

      // Verify old invitation was marked revoked
      const updatedOldInv = await adminPrisma.prisma.organizationInvitation.findUnique({
        where: { id: oldInv.id },
      });
      expect(updatedOldInv?.revokedAt).not.toBeNull();
    });

    it("11. Bob MEMBER can list suppliers (200) in Org A", async () => {
      const res = await request(httpServer)
        .get(`/v1/organizations/${orgAId}/suppliers`)
        .set("Authorization", `Bearer ${bobVerifiedToken}`)
        .expect(200);

      const bobListBody = res.body as SupplierListResponseBody;
      expect(bobListBody.items.length).toBeGreaterThanOrEqual(1);
    });

    it("12. Bob MEMBER creating supplier in Org A receives HTTP 403 Forbidden", async () => {
      const res = await request(httpServer)
        .post(`/v1/organizations/${orgAId}/suppliers`)
        .set("Authorization", `Bearer ${bobVerifiedToken}`)
        .set("Idempotency-Key", crypto.randomUUID())
        .send({ code: "forbidden-supplier", name: "Forbidden" })
        .expect(403);

      const bobSupErr = res.body as ErrorResponseBody;
      expect(bobSupErr.error).toBe("Forbidden");
      expect(bobSupErr.message).toBe("Insufficient organization permission.");

      // Verify denied write created no row
      const deniedRow = await adminPrisma.prisma.supplier.findFirst({
        where: { code: "forbidden-supplier" },
      });
      expect(deniedRow).toBeNull();
    });

    it("13. Bob MEMBER creating invitation in Org A receives HTTP 403 Forbidden", async () => {
      const res = await request(httpServer)
        .post(`/v1/organizations/${orgAId}/invitations`)
        .set("Authorization", `Bearer ${bobVerifiedToken}`)
        .send({ email: "charlie@example.com" })
        .expect(403);

      const bobInvErr = res.body as ErrorResponseBody;
      expect(bobInvErr.error).toBe("Forbidden");
      expect(bobInvErr.message).toBe("Insufficient organization permission.");

      // Verify denied write created no row
      const deniedInv = await adminPrisma.prisma.organizationInvitation.findFirst({
        where: { invitedEmail: "charlie@example.com" },
      });
      expect(deniedInv).toBeNull();
    });

    it("14. Non-member Charlie accessing Org A suppliers or invitations receives HTTP 404", async () => {
      await request(httpServer)
        .get(`/v1/organizations/${orgAId}/suppliers`)
        .set("Authorization", `Bearer ${charlieToken}`)
        .expect(404);

      await request(httpServer)
        .post(`/v1/organizations/${orgAId}/invitations`)
        .set("Authorization", `Bearer ${charlieToken}`)
        .send({ email: "someone@example.test" })
        .expect(404);
    });

    it("15. Row Level Security policies on organization_invitations and organization_memberships are enabled and forced", async () => {
      const adminClient = new PgClient({ connectionString: adminUri });
      await adminClient.connect();
      try {
        const rlsCheck = await adminClient.query(`
          SELECT relname, relrowsecurity, relforcerowsecurity
          FROM pg_class
          WHERE relname IN ('organization_invitations', 'organization_memberships', 'suppliers');
        `);

        expect(rlsCheck.rows.length).toBe(3);
        const rows = rlsCheck.rows as PgClassRow[];
        for (const row of rows) {
          expect(row.relrowsecurity).toBe(true);
          expect(row.relforcerowsecurity).toBe(true);
        }
      } finally {
        await adminClient.end();
      }
    });
  });
});
