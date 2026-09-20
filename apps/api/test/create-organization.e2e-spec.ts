import crypto from "node:crypto";
import http, { type Server as HttpServer } from "node:http";
import type { AddressInfo } from "node:net";
import { execSync } from "node:child_process";
import type { Server } from "node:http";
import path from "node:path";
import { INestApplication } from "@nestjs/common";
import { Test, TestingModule } from "@nestjs/testing";
import { createDatabaseClient, type DatabaseClient } from "@procureflow/database";
import { PostgreSqlContainer, StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import jwt from "jsonwebtoken";
import request from "supertest";
import { AppModule } from "../src/app.module.js";
import { configureApplication } from "../src/configure-application.js";
import { DATABASE_CONFIG } from "../src/database/database.tokens.js";
import { OIDC_CONFIGURATION } from "../src/auth/auth.tokens.js";

interface OrganizationResponseBody {
  id: string;
  slug: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

interface ErrorResponseBody {
  statusCode: number;
  message: string | string[];
  error: string;
}

describe("POST /v1/organizations Integration Proof (PostgreSQL 18 Testcontainers)", () => {
  let container: StartedPostgreSqlContainer;
  let appUri: string;
  let migratorUri: string;
  let app: INestApplication;
  let adminClient: DatabaseClient;

  let privateKey: crypto.KeyObject;
  let publicKey: crypto.KeyObject;
  let jwksServer: HttpServer;
  let jwksUrl: string;
  let validToken: string;
  const oidcIssuer = "https://auth.procureflow.local/realms/procureflow";
  const oidcAudience = "procureflow-api";
  const keyId = "test-key-create-org";

  beforeAll(async () => {
    // 1. Generate ephemeral RSA keypair and start JWKS server
    const keys = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
    privateKey = keys.privateKey;
    publicKey = keys.publicKey;

    const jwk = publicKey.export({ format: "jwk" }) as Record<string, unknown>;
    jwk.kid = keyId;
    jwk.use = "sig";
    jwk.alg = "RS256";

    jwksServer = http.createServer((req, res) => {
      if (req.url === "/certs") {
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

    validToken = jwt.sign(
      {
        iss: oidcIssuer,
        sub: "user-creator-123",
        aud: oidcAudience,
        exp: Math.floor(Date.now() / 1000) + 3600,
        email: "creator@example.com",
        name: "Organization Creator",
      },
      privateKey,
      {
        algorithm: "RS256",
        header: {
          alg: "RS256",
          typ: "JWT",
          kid: keyId,
        },
      },
    );

    // 2. Start disposable real PostgreSQL 18 container
    container = await new PostgreSqlContainer("postgres:18.6-bookworm")
      .withDatabase("procureflow")
      .withUsername("postgres")
      .withPassword("super_admin_pass_123")
      .start();

    const host = container.getHost();
    const pgPort = container.getPort();
    const adminUri = container.getConnectionUri();

    // 3. Initialize ProcureFlow roles and schema permissions via admin Prisma client
    adminClient = createDatabaseClient({ connectionString: adminUri });

    await adminClient.prisma.$executeRawUnsafe(`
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

    // 4. Deploy all committed migrations via direct migrator connection
    migratorUri = `postgresql://procureflow_migrator:migrator_pass_123@${host}:${pgPort}/procureflow`;
    appUri = `postgresql://procureflow_app:app_pass_123@${host}:${pgPort}/procureflow`;

    const dbPkgRoot = path.resolve(__dirname, "../../../packages/database");
    execSync("pnpm prisma migrate deploy", {
      cwd: dbPkgRoot,
      env: {
        ...process.env,
        DIRECT_DATABASE_URL: migratorUri,
      },
      stdio: "pipe",
    });

    // 5. Bootstrap Nest application with configureApplication boundary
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
  }, 180000);

  afterAll(async () => {
    if (app) {
      await app.close();
    }
    if (adminClient) {
      await adminClient.close();
    }
    if (jwksServer) {
      await new Promise<void>((resolve) => jwksServer.close(() => resolve()));
    }
    if (container) {
      await container.stop();
    }
  }, 60000);

  describe("A. Real Create Path", () => {
    it("rejects unauthenticated request with HTTP 401 Unauthorized", async () => {
      const server = app.getHttpServer() as Server;
      await request(server)
        .post("/v1/organizations")
        .send({
          slug: "unauth-org",
          name: "Unauth Org",
        })
        .expect(401);
    });

    it("creates an organization, trims name, returns 201 with public contract, and persists to PostgreSQL", async () => {
      const server = app.getHttpServer() as Server;
      const response = await request(server)
        .post("/v1/organizations")
        .set("Authorization", `Bearer ${validToken}`)
        .send({
          slug: "solidstorm",
          name: " SolidStorm ",
        })
        .expect(201);

      expect(response.headers["content-type"]).toMatch(/application\/json/);
      const body = response.body as OrganizationResponseBody;
      expect(body).toMatchObject({
        slug: "solidstorm",
        name: "SolidStorm",
      });
      expect(typeof body.id).toBe("string");
      expect(body.id.length).toBeGreaterThan(0);

      // Verify ISO date serialization
      expect(new Date(body.createdAt).toISOString()).toBe(body.createdAt);
      expect(new Date(body.updatedAt).toISOString()).toBe(body.updatedAt);

      // Direct PostgreSQL verification: organization row
      const dbRows = await adminClient.prisma.organization.findMany({
        where: { slug: "solidstorm" },
      });
      expect(dbRows).toHaveLength(1);
      const row = dbRows[0];
      expect(row?.slug).toBe("solidstorm");
      expect(row?.name).toBe("SolidStorm");
      expect(row?.id).toBe(body.id);

      // Direct PostgreSQL verification: creator user and OWNER membership
      const user = await adminClient.prisma.user.findFirst({
        where: { authIssuer: oidcIssuer, authSubject: "user-creator-123" },
      });
      expect(user).not.toBeNull();
      expect(user?.email).toBe("creator@example.com");

      const membership = await adminClient.prisma.organizationMembership.findFirst({
        where: { organizationId: body.id, userId: user!.id },
      });
      expect(membership).not.toBeNull();
      expect(membership?.role).toBe("OWNER");
    });
  });

  describe("B. Sequential Duplicate Path", () => {
    it("rejects duplicate slug creation with HTTP 409 and maintains single database row", async () => {
      const server = app.getHttpServer() as Server;

      // 1. Initial create -> 201
      await request(server)
        .post("/v1/organizations")
        .set("Authorization", `Bearer ${validToken}`)
        .send({
          slug: "alpha-corp",
          name: "Alpha Corp",
        })
        .expect(201);

      // 2. Sequential duplicate attempt -> 409
      const dupResponse = await request(server)
        .post("/v1/organizations")
        .set("Authorization", `Bearer ${validToken}`)
        .send({
          slug: "alpha-corp",
          name: "Alpha Corp Duplicate",
        })
        .expect(409);

      expect(dupResponse.headers["content-type"]).toMatch(/application\/json/);
      const dupBody = dupResponse.body as ErrorResponseBody;
      expect(dupBody).toEqual({
        statusCode: 409,
        message: "Organization slug 'alpha-corp' is already in use",
        error: "Conflict",
      });

      // Verify strict redaction of persistence internals
      const payloadStr = JSON.stringify(dupBody);
      expect(payloadStr).not.toContain("Prisma");
      expect(payloadStr).not.toContain("P2002");
      expect(payloadStr).not.toContain("organizations_slug_key");
      expect(payloadStr).not.toContain("SQL");
      expect(payloadStr).not.toContain("postgresql");

      // Verify database contains exactly one row for this slug
      const count = await adminClient.prisma.organization.count({
        where: { slug: "alpha-corp" },
      });
      expect(count).toBe(1);
    });
  });

  describe("C. Concurrent Duplicate Path", () => {
    it("handles concurrent creation requests race-free, returning sorted statuses [201, 409] with exactly 1 row", async () => {
      const server = app.getHttpServer() as Server;
      const concurrentSlug = "concurrent-race";

      const [resA, resB] = await Promise.all([
        request(server)
          .post("/v1/organizations")
          .set("Authorization", `Bearer ${validToken}`)
          .send({ slug: concurrentSlug, name: "Concurrent Race A" }),
        request(server)
          .post("/v1/organizations")
          .set("Authorization", `Bearer ${validToken}`)
          .send({ slug: concurrentSlug, name: "Concurrent Race B" }),
      ]);

      const statuses = [resA.status, resB.status].sort();
      expect(statuses).toEqual([201, 409]);

      // Verify the 409 response was sanitized
      const failedResponse = resA.status === 409 ? resA : resB;
      const failedBody = failedResponse.body as ErrorResponseBody;
      expect(failedBody).toEqual({
        statusCode: 409,
        message: `Organization slug '${concurrentSlug}' is already in use`,
        error: "Conflict",
      });

      // Verify exactly 1 row exists in PostgreSQL
      const count = await adminClient.prisma.organization.count({
        where: { slug: concurrentSlug },
      });
      expect(count).toBe(1);
    });
  });

  describe("D. Validation and Non-Whitelisted Guardrails", () => {
    it("returns HTTP 400 when unknown/extraneous properties are provided", async () => {
      const server = app.getHttpServer() as Server;
      const response = await request(server)
        .post("/v1/organizations")
        .set("Authorization", `Bearer ${validToken}`)
        .send({
          slug: "clean-slug",
          name: "Clean Name",
          role: "admin", // Unknown property
        })
        .expect(400);

      const errBody = response.body as ErrorResponseBody;
      expect(errBody.statusCode).toBe(400);
      expect(errBody.message).toEqual(
        expect.arrayContaining([expect.stringContaining("property role should not exist")]),
      );
    });

    it("returns HTTP 400 when name is only whitespace", async () => {
      const server = app.getHttpServer() as Server;
      const response = await request(server)
        .post("/v1/organizations")
        .set("Authorization", `Bearer ${validToken}`)
        .send({
          slug: "whitespace-test",
          name: "      ",
        })
        .expect(400);

      const errBody = response.body as ErrorResponseBody;
      expect(errBody.statusCode).toBe(400);
    });

    it("returns HTTP 400 when trimmed name length is less than 2 characters", async () => {
      const server = app.getHttpServer() as Server;
      const response = await request(server)
        .post("/v1/organizations")
        .set("Authorization", `Bearer ${validToken}`)
        .send({
          slug: "short-name-test",
          name: "   Z   ",
        })
        .expect(400);

      const errBody = response.body as ErrorResponseBody;
      expect(errBody.statusCode).toBe(400);
    });

    it("returns HTTP 400 when slug format is invalid (uppercase)", async () => {
      const server = app.getHttpServer() as Server;
      const response = await request(server)
        .post("/v1/organizations")
        .set("Authorization", `Bearer ${validToken}`)
        .send({
          slug: "UPPERCASE-SLUG",
          name: "Valid Corp",
        })
        .expect(400);

      const errBody = response.body as ErrorResponseBody;
      expect(errBody.statusCode).toBe(400);
    });

    it("returns HTTP 400 when slug format is invalid (leading hyphen)", async () => {
      const server = app.getHttpServer() as Server;
      const response = await request(server)
        .post("/v1/organizations")
        .set("Authorization", `Bearer ${validToken}`)
        .send({
          slug: "-leading-hyphen",
          name: "Valid Corp",
        })
        .expect(400);

      const errBody = response.body as ErrorResponseBody;
      expect(errBody.statusCode).toBe(400);
    });
  });

  describe("E. URI Versioning and Health Isolation", () => {
    it("serves health endpoints version-neutrally and preserves HTTP 200", async () => {
      const server = app.getHttpServer() as Server;

      // Version-neutral health routes succeed
      await request(server).get("/health/live").expect(200);
      await request(server).get("/health/ready").expect(200);

      // Versioned health routes do not exist
      await request(server).get("/v1/health/live").expect(404);
      await request(server).get("/v1/health/ready").expect(404);

      // Unversioned business route does not exist
      await request(server)
        .post("/organizations")
        .set("Authorization", `Bearer ${validToken}`)
        .send({ slug: "no-version", name: "No Version" })
        .expect(404);
    });
  });
});
