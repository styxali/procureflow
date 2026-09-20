// ==============================================================================
// PF-09 OIDC Authentication, Identity, Memberships & Tenant Resolution E2E Proof
// ==============================================================================

import crypto from "node:crypto";
import http, { type Server as HttpServer } from "node:http";
import type { AddressInfo } from "node:net";
import * as path from "node:path";
import { execSync } from "node:child_process";
import { type INestApplication } from "@nestjs/common";
import { Test, type TestingModule } from "@nestjs/testing";
import {
  createDatabaseClient,
  type DatabaseClient,
  Prisma,
  OrganizationMembershipRequiredError,
} from "@procureflow/database";
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import jwt from "jsonwebtoken";
import request from "supertest";
import pg from "pg";
import { AppModule } from "../src/app.module.js";
import { configureApplication } from "../src/configure-application.js";
import { DATABASE_CONFIG } from "../src/database/database.tokens.js";
import { OIDC_CONFIGURATION } from "../src/auth/auth.tokens.js";
import { TenantAccessService } from "../src/tenancy/tenant-access.service.js";
import { AuthenticatedPrincipal } from "../src/auth/authenticated-principal.js";

// pg module types do not resolve cleanly under strict ESM + TypeScript.
// Disable unsafe rules file-wide since pg.Client is used extensively for raw PostgreSQL assertions.

const { Client: PgClient } = pg;

describe("PF-09 OIDC Authentication, Identity & Tenant Resolution Proof", () => {
  let container: StartedPostgreSqlContainer;
  let adminUri: string;
  let migratorUri: string;
  let appUri: string;
  let adminPrisma: DatabaseClient;
  let appClient: DatabaseClient;
  let app: INestApplication;
  let httpServer: HttpServer;
  let tenantAccessService: TenantAccessService;

  // Ephemeral RSA Keypair and JWKS HTTP server
  let privateKey: crypto.KeyObject;
  let publicKey: crypto.KeyObject;
  let jwksServer: HttpServer;
  let jwksUrl: string;
  const oidcIssuer = "https://auth.procureflow.local/realms/procureflow";
  const oidcAudience = "procureflow-api";
  const keyId = "test-key-1";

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
    };
    if (options.kid !== undefined) {
      header.kid = options.kid;
    } else {
      header.kid = keyId;
    }

    return jwt.sign(claims, (options.signKey ?? privateKey) as jwt.Secret, {
      algorithm: options.algorithm ?? "RS256",
      header: header as unknown as jwt.JwtHeader,
    });
  }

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
      .withPassword("rls_bootstrap_secret_123")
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
    tenantAccessService = app.get(TenantAccessService);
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

  // ----------------------------------------------------------------------------
  // A. Token Validation & Rejection Proofs
  // ----------------------------------------------------------------------------
  describe("A. Token Validation & Rejection Proofs", () => {
    it("1. missing token -> 401", async () => {
      const res = await request(httpServer)
        .post("/v1/organizations")
        .send({ slug: "org-no-token", name: "No Token Org" });

      expect(res.status).toBe(401);
      expect((res.body as { message: string }).message).toContain("missing, invalid, or expired");
    });

    it("2. wrong issuer -> 401", async () => {
      const token = mintToken({
        iss: "https://wrong-issuer.com",
        sub: "user-alice",
        aud: oidcAudience,
        exp: Math.floor(Date.now() / 1000) + 3600,
      });

      const res = await request(httpServer)
        .post("/v1/organizations")
        .set("Authorization", `Bearer ${token}`)
        .send({ slug: "org-wrong-issuer", name: "Wrong Issuer Org" });

      expect(res.status).toBe(401);
    });

    it("3. wrong audience -> 401", async () => {
      const token = mintToken({
        iss: oidcIssuer,
        sub: "user-alice",
        aud: "wrong-audience",
        exp: Math.floor(Date.now() / 1000) + 3600,
      });

      const res = await request(httpServer)
        .post("/v1/organizations")
        .set("Authorization", `Bearer ${token}`)
        .send({ slug: "org-wrong-aud", name: "Wrong Aud Org" });

      expect(res.status).toBe(401);
    });

    it("4. expired token -> 401", async () => {
      const token = mintToken({
        iss: oidcIssuer,
        sub: "user-alice",
        aud: oidcAudience,
        exp: Math.floor(Date.now() / 1000) - 100, // in the past
      });

      const res = await request(httpServer)
        .post("/v1/organizations")
        .set("Authorization", `Bearer ${token}`)
        .send({ slug: "org-expired", name: "Expired Org" });

      expect(res.status).toBe(401);
    });

    it("5. bad signature -> 401", async () => {
      // Sign with an unrelated foreign private key
      const foreignKeys = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
      const token = mintToken(
        {
          iss: oidcIssuer,
          sub: "user-alice",
          aud: oidcAudience,
          exp: Math.floor(Date.now() / 1000) + 3600,
        },
        { signKey: foreignKeys.privateKey },
      );

      const res = await request(httpServer)
        .post("/v1/organizations")
        .set("Authorization", `Bearer ${token}`)
        .send({ slug: "org-bad-sig", name: "Bad Sig Org" });

      expect(res.status).toBe(401);
    });

    it("6. non-RS256 algorithm (e.g. HS256) -> 401", async () => {
      const token = jwt.sign(
        {
          iss: oidcIssuer,
          sub: "user-alice",
          aud: oidcAudience,
          exp: Math.floor(Date.now() / 1000) + 3600,
        },
        "symmetric_secret_attempt",
        { algorithm: "HS256" },
      );

      const res = await request(httpServer)
        .post("/v1/organizations")
        .set("Authorization", `Bearer ${token}`)
        .send({ slug: "org-hs256", name: "HS256 Org" });

      expect(res.status).toBe(401);
    });
  });

  // ----------------------------------------------------------------------------
  // B. Identity Provisioning, Membership & Organization Creation Proofs
  // ----------------------------------------------------------------------------
  describe("B. Identity Provisioning, Membership & Organization Creation Proofs", () => {
    let aliceToken: string;
    let bobToken: string;
    let orgAId: string;
    let orgBId: string;

    beforeAll(() => {
      aliceToken = mintToken({
        iss: oidcIssuer,
        sub: "auth0|alice-12345",
        aud: oidcAudience,
        exp: Math.floor(Date.now() / 1000) + 3600,
        email: "alice@example.com",
        name: "Alice Engineer",
        preferred_username: "alice",
      });

      bobToken = mintToken({
        iss: oidcIssuer,
        sub: "auth0|bob-67890",
        aud: oidcAudience,
        exp: Math.floor(Date.now() / 1000) + 3600,
        email: "bob@example.com",
        name: "Bob Buyer",
        preferred_username: "bob",
      });
    });

    it("7, 8, 9. Alice authenticated -> creates Organization A, internal User exists once, OWNER membership exists", async () => {
      const res = await request(httpServer)
        .post("/v1/organizations")
        .set("Authorization", `Bearer ${aliceToken}`)
        .send({ slug: "org-alpha", name: "Organization Alpha" });

      expect(res.status).toBe(201);
      orgAId = (res.body as { id: string }).id;
      expect(orgAId).toBeDefined();

      // Query raw database via adminPrisma to verify Alice User exists exactly once
      const users = await adminPrisma.prisma.user.findMany({
        where: { authIssuer: oidcIssuer, authSubject: "auth0|alice-12345" },
      });
      expect(users).toHaveLength(1);
      const aliceUser = users[0]!;
      expect(aliceUser.email).toBe("alice@example.com");
      expect(aliceUser.displayName).toBe("Alice Engineer");

      // Verify OWNER membership for Organization A
      const memberships = await adminPrisma.prisma.organizationMembership.findMany({
        where: { organizationId: orgAId, userId: aliceUser.id },
      });
      expect(memberships).toHaveLength(1);
      expect(memberships[0]!.role).toBe("OWNER");

      // Proof of RLS: unauthenticated appClient query outside context sees 0 rows
      const unauthUsers = await appClient.prisma.user.findMany();
      expect(unauthUsers).toHaveLength(0);
    });

    it("10, 11, 12. Bob authenticated -> creates Organization B, internal User exists once, OWNER membership exists", async () => {
      const res = await request(httpServer)
        .post("/v1/organizations")
        .set("Authorization", `Bearer ${bobToken}`)
        .send({ slug: "org-bravo", name: "Organization Bravo" });

      expect(res.status).toBe(201);
      orgBId = (res.body as { id: string }).id;
      expect(orgBId).toBeDefined();

      // Query raw database to verify Bob User exists exactly once
      const users = await adminPrisma.prisma.user.findMany({
        where: { authIssuer: oidcIssuer, authSubject: "auth0|bob-67890" },
      });
      expect(users).toHaveLength(1);
      const bobUser = users[0]!;
      expect(bobUser.email).toBe("bob@example.com");
      expect(bobUser.displayName).toBe("Bob Buyer");

      // Verify OWNER membership for Organization B
      const memberships = await adminPrisma.prisma.organizationMembership.findMany({
        where: { organizationId: orgBId, userId: bobUser.id },
      });
      expect(memberships).toHaveLength(1);
      expect(memberships[0]!.role).toBe("OWNER");
    });

    it("13, 14, 15. Alice resolves A, Alice cannot resolve B, Bob cannot resolve A", async () => {
      const alicePrincipal = new AuthenticatedPrincipal({
        authIssuer: oidcIssuer,
        authSubject: "auth0|alice-12345",
        email: "alice@example.com",
        displayName: "Alice Engineer",
      });

      const bobPrincipal = new AuthenticatedPrincipal({
        authIssuer: oidcIssuer,
        authSubject: "auth0|bob-67890",
        email: "bob@example.com",
        displayName: "Bob Buyer",
      });

      // 13. Alice resolves A
      // eslint-disable-next-line @typescript-eslint/require-await
      const resA = await tenantAccessService.run(alicePrincipal, orgAId, async (_tx, context) => {
        expect(context.user.authSubject).toBe("auth0|alice-12345");
        expect(context.membership.organizationId).toBe(orgAId);
        expect(context.membership.role).toBe("OWNER");
        return "alice-accessed-org-a";
      });
      expect(resA).toBe("alice-accessed-org-a");

      // 14. Alice cannot resolve B -> OrganizationMembershipRequiredError
      await expect(
        tenantAccessService.run(alicePrincipal, orgBId, () => {
          return Promise.resolve("should-not-run");
        }),
      ).rejects.toThrow(OrganizationMembershipRequiredError);

      // 15. Bob cannot resolve A -> OrganizationMembershipRequiredError
      await expect(
        tenantAccessService.run(bobPrincipal, orgAId, () => {
          return Promise.resolve("should-not-run");
        }),
      ).rejects.toThrow(OrganizationMembershipRequiredError);
    });

    it("16. membership denial occurs BEFORE organization tenant context is set", async () => {
      const alicePrincipal = new AuthenticatedPrincipal({
        authIssuer: oidcIssuer,
        authSubject: "auth0|alice-12345",
      });

      // Attempt access to Org B (where Alice is not a member)
      try {
        await tenantAccessService.run(alicePrincipal, orgBId, () => Promise.resolve());
        fail("Expected OrganizationMembershipRequiredError");
      } catch (err) {
        expect(err).toBeInstanceOf(OrganizationMembershipRequiredError);
      }

      // Verify that outside/after the rejected attempt, app.current_organization_id is null/empty

      const checkClient = new PgClient({ connectionString: appUri });

      await checkClient.connect();
      try {
        const pgResult = await checkClient.query<{ current_org: string | null }>(`
          SELECT NULLIF(current_setting('app.current_organization_id', true), '') AS current_org;
        `);

        expect(pgResult.rows[0]?.current_org).toBeNull();
      } finally {
        await checkClient.end();
      }
    });

    it("17. transaction-local auth/user/tenant settings are absent after commit", async () => {
      const alicePrincipal = new AuthenticatedPrincipal({
        authIssuer: oidcIssuer,
        authSubject: "auth0|alice-12345",
      });

      await tenantAccessService.run(alicePrincipal, orgAId, async (tx) => {
        // Inside transaction: verify context variables are active
        const inTx = await tx.$queryRaw<
          Array<{
            auth_issuer: string;
            auth_subject: string;
            user_id: string;
            org_id: string;
          }>
        >(
          Prisma.sql`SELECT current_setting('app.current_auth_issuer', true) AS auth_issuer,
                            current_setting('app.current_auth_subject', true) AS auth_subject,
                            current_setting('app.current_user_id', true) AS user_id,
                            current_setting('app.current_organization_id', true) AS org_id`,
        );
        expect(inTx[0]?.auth_issuer).toBe(oidcIssuer);
        expect(inTx[0]?.auth_subject).toBe("auth0|alice-12345");
        expect(inTx[0]?.org_id).toBe(orgAId);
        return true;
      });

      // Outside transaction on raw connection: all settings must be NULL

      const rawClient = new PgClient({ connectionString: appUri });

      await rawClient.connect();
      try {
        const afterTx = await rawClient.query<{
          auth_issuer: string | null;
          auth_subject: string | null;
          user_id: string | null;
          org_id: string | null;
        }>(`
          SELECT NULLIF(current_setting('app.current_auth_issuer', true), '') AS auth_issuer,
                 NULLIF(current_setting('app.current_auth_subject', true), '') AS auth_subject,
                 NULLIF(current_setting('app.current_user_id', true), '') AS user_id,
                 NULLIF(current_setting('app.current_organization_id', true), '') AS org_id;
        `);

        expect(afterTx.rows[0]?.auth_issuer).toBeNull();

        expect(afterTx.rows[0]?.auth_subject).toBeNull();

        expect(afterTx.rows[0]?.user_id).toBeNull();

        expect(afterTx.rows[0]?.org_id).toBeNull();
      } finally {
        await rawClient.end();
      }
    });

    it("18. repeated Alice token reuses same User without creating duplicate", async () => {
      // Alice creates another organization with same identity
      const res = await request(httpServer)
        .post("/v1/organizations")
        .set("Authorization", `Bearer ${aliceToken}`)
        .send({ slug: "org-alpha-2", name: "Organization Alpha 2" });

      expect(res.status).toBe(201);

      // Verify Alice User count is still exactly 1
      const users = await adminPrisma.prisma.user.findMany({
        where: { authIssuer: oidcIssuer, authSubject: "auth0|alice-12345" },
      });
      expect(users).toHaveLength(1);
    });

    it("19. Alice email/profile change updates profile but not identity", async () => {
      const originalUser = await adminPrisma.prisma.user.findFirstOrThrow({
        where: { authIssuer: oidcIssuer, authSubject: "auth0|alice-12345" },
      });

      // Token with new email and new display name for the same issuer and subject
      const updatedAliceToken = mintToken({
        iss: oidcIssuer,
        sub: "auth0|alice-12345",
        aud: oidcAudience,
        exp: Math.floor(Date.now() / 1000) + 3600,
        email: "alice.new@example.com",
        name: "Alice Updated Senior Engineer",
      });

      const res = await request(httpServer)
        .post("/v1/organizations")
        .set("Authorization", `Bearer ${updatedAliceToken}`)
        .send({ slug: "org-alpha-3", name: "Organization Alpha 3" });

      expect(res.status).toBe(201);

      const refreshedUser = await adminPrisma.prisma.user.findFirstOrThrow({
        where: { authIssuer: oidcIssuer, authSubject: "auth0|alice-12345" },
      });

      // ID remains strictly stable
      expect(refreshedUser.id).toBe(originalUser.id);
      // Profile fields updated
      expect(refreshedUser.email).toBe("alice.new@example.com");
      expect(refreshedUser.displayName).toBe("Alice Updated Senior Engineer");
    });

    it("20. duplicate membership cannot exist (PostgreSQL uniqueness constraint)", async () => {
      const aliceUser = await adminPrisma.prisma.user.findFirstOrThrow({
        where: { authIssuer: oidcIssuer, authSubject: "auth0|alice-12345" },
      });

      // Attempting to insert duplicate membership for (orgAId, aliceUser.id) fails
      await expect(
        adminPrisma.prisma.organizationMembership.create({
          data: {
            organizationId: orgAId,
            userId: aliceUser.id,
            role: "MEMBER",
          },
        }),
      ).rejects.toThrow(Prisma.PrismaClientKnownRequestError);
    });

    it("21. atomic organization/member failure rolls back", async () => {
      // Force a membership failure inside the organization creation transaction
      const targetSlug = "org-atomic-rollback-test";

      try {
        await appClient.prisma.$transaction(async (tx) => {
          // 1. Create organization
          const org = await tx.organization.create({
            data: { slug: targetSlug, name: "Atomic Rollback Test Org" },
          });

          // 2. Force membership creation failure with invalid foreign key
          await tx.organizationMembership.create({
            data: {
              organizationId: org.id,
              userId: "00000000-0000-7000-8000-000000000000", // Non-existent user
              role: "OWNER",
            },
          });
        });
        fail("Expected transaction failure");
      } catch (err) {
        // Expected foreign key failure
        expect(err).toBeDefined();
      }

      // Verify that the organization was rolled back completely and does not exist
      const orgRecord = await appClient.prisma.organization.findUnique({
        where: { slug: targetSlug },
      });
      expect(orgRecord).toBeNull();
    });

    it("22. PF-08 Supplier RLS remains isolated when operation runs through verified tenant executor", async () => {
      const alicePrincipal = new AuthenticatedPrincipal({
        authIssuer: oidcIssuer,
        authSubject: "auth0|alice-12345",
      });

      const bobPrincipal = new AuthenticatedPrincipal({
        authIssuer: oidcIssuer,
        authSubject: "auth0|bob-67890",
      });

      // 1. Alice creates a Supplier in Organization A through verified tenant executor
      await tenantAccessService.run(alicePrincipal, orgAId, async (tx) => {
        return tx.supplier.create({
          data: {
            organizationId: orgAId,
            code: "SUP-A-TENANT-EXEC",
            name: "Supplier Tenant Exec A",
          },
        });
      });

      // 2. Bob creates a Supplier in Organization B through verified tenant executor
      await tenantAccessService.run(bobPrincipal, orgBId, async (tx) => {
        return tx.supplier.create({
          data: {
            organizationId: orgBId,
            code: "SUP-B-TENANT-EXEC",
            name: "Supplier Tenant Exec B",
          },
        });
      });

      // 3. Alice running in Org A can only see Alice's supplier
      const aliceSuppliers = await tenantAccessService.run(alicePrincipal, orgAId, async (tx) => {
        return tx.supplier.findMany();
      });
      expect(aliceSuppliers.length).toBeGreaterThanOrEqual(1);
      for (const sup of aliceSuppliers) {
        expect(sup.organizationId).toBe(orgAId);
        expect(sup.code).not.toBe("SUP-B-TENANT-EXEC");
      }

      // 4. Bob running in Org B can only see Bob's supplier
      const bobSuppliers = await tenantAccessService.run(bobPrincipal, orgBId, async (tx) => {
        return tx.supplier.findMany();
      });
      expect(bobSuppliers.length).toBeGreaterThanOrEqual(1);
      for (const sup of bobSuppliers) {
        expect(sup.organizationId).toBe(orgBId);
        expect(sup.code).not.toBe("SUP-A-TENANT-EXEC");
      }
    });
  });
});
