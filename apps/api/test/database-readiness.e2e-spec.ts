import type { Server } from "node:http";
import { INestApplication } from "@nestjs/common";
import { Test, TestingModule } from "@nestjs/testing";
import { PostgreSqlContainer, StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import request from "supertest";
import { AppModule } from "../src/app.module.js";
import { configureApplication } from "../src/configure-application.js";
import { DatabaseService } from "../src/database/database.service.js";
import { DATABASE_CONFIG } from "../src/database/database.tokens.js";

describe("Database Readiness Integration (e2e with PostgreSQL 18)", () => {
  let container: StartedPostgreSqlContainer;
  let postgresUri: string;

  beforeAll(async () => {
    // Spin up real disposable PostgreSQL 18.6 container
    container = await new PostgreSqlContainer("postgres:18.6-bookworm")
      .withDatabase("procureflow")
      .withUsername("procureflow_app")
      .withPassword("super_secret_test_password")
      .start();

    postgresUri = container.getConnectionUri();
  }, 60000);

  afterAll(async () => {
    if (container) {
      await container.stop();
    }
  });

  describe("Healthy PostgreSQL Path", () => {
    let app: INestApplication;

    beforeAll(async () => {
      const moduleFixture: TestingModule = await Test.createTestingModule({
        imports: [AppModule],
      })
        .overrideProvider(DATABASE_CONFIG)
        .useValue({ databaseUrl: postgresUri })
        .compile();

      app = moduleFixture.createNestApplication();
      configureApplication(app);
      await app.init();
    });

    afterAll(async () => {
      if (app) {
        await app.close();
      }
    });

    it("GET /health/ready returns HTTP 200 with database status up", async () => {
      const server = app.getHttpServer() as Server;
      const response = await request(server).get("/health/ready").expect(200);

      expect(response.headers["content-type"]).toMatch(/application\/json/);
      expect(response.body).toEqual({
        status: "ok",
        info: {
          database: {
            status: "up",
          },
        },
        error: {},
        details: {
          database: {
            status: "up",
          },
        },
      });
    });

    it("GET /health/live returns HTTP 200 while database is healthy", async () => {
      const server = app.getHttpServer() as Server;
      const response = await request(server).get("/health/live").expect(200);

      expect(response.body).toEqual({
        status: "ok",
        service: "procureflow-api",
      });
    });

    it("maintains a single database client lifecycle across service calls", () => {
      const dbService = app.get(DatabaseService);
      const client1 = dbService.getClient();
      const client2 = dbService.getClient();
      expect(client1).toBe(client2);
    });
  });

  describe("Unavailable PostgreSQL Path", () => {
    let app: INestApplication;
    const unavailableUri =
      "postgresql://procureflow_app:super_secret_test_password@127.0.0.1:54329/procureflow";

    beforeAll(async () => {
      const moduleFixture: TestingModule = await Test.createTestingModule({
        imports: [AppModule],
      })
        .overrideProvider(DATABASE_CONFIG)
        .useValue({ databaseUrl: unavailableUri })
        .compile();

      app = moduleFixture.createNestApplication();
      configureApplication(app);
      await app.init();
    });

    afterAll(async () => {
      if (app) {
        await app.close();
      }
    });

    it("GET /health/ready returns HTTP 503 and strictly redacts credentials and error details", async () => {
      const server = app.getHttpServer() as Server;
      const response = await request(server).get("/health/ready").expect(503);

      expect(response.headers["content-type"]).toMatch(/application\/json/);
      expect(response.body).toEqual({
        status: "error",
        info: {},
        error: {
          database: {
            status: "down",
            message: "Database ping failed",
          },
        },
        details: {
          database: {
            status: "down",
            message: "Database ping failed",
          },
        },
      });

      // Strict redaction assertions:
      const bodyString = JSON.stringify(response.body);
      expect(bodyString).not.toContain("super_secret_test_password");
      expect(bodyString).not.toContain("54329");
      expect(bodyString).not.toContain("procureflow_app");
      expect(bodyString).not.toContain("ECONNREFUSED");
      expect(bodyString).not.toContain("SELECT 1");
    });

    it("GET /health/live remains HTTP 200 during complete PostgreSQL failure (liveness independence)", async () => {
      const server = app.getHttpServer() as Server;
      const response = await request(server).get("/health/live").expect(200);

      expect(response.body).toEqual({
        status: "ok",
        service: "procureflow-api",
      });
    });
  });

  describe("Missing Database Configuration Path", () => {
    let app: INestApplication;

    beforeAll(async () => {
      const moduleFixture: TestingModule = await Test.createTestingModule({
        imports: [AppModule],
      })
        .overrideProvider(DATABASE_CONFIG)
        .useValue(null)
        .compile();

      app = moduleFixture.createNestApplication();
      await app.init();
    });

    afterAll(async () => {
      if (app) {
        await app.close();
      }
    });

    it("GET /health/ready returns HTTP 503 when DATABASE_URL is unconfigured", async () => {
      const server = app.getHttpServer() as Server;
      const response = await request(server).get("/health/ready").expect(503);

      expect(response.body).toEqual({
        status: "error",
        info: {},
        error: {
          database: {
            status: "down",
            message: "Database ping failed",
          },
        },
        details: {
          database: {
            status: "down",
            message: "Database ping failed",
          },
        },
      });
    });

    it("GET /health/live returns HTTP 200 even when database is not configured", async () => {
      const server = app.getHttpServer() as Server;
      const response = await request(server).get("/health/live").expect(200);

      expect(response.body).toEqual({
        status: "ok",
        service: "procureflow-api",
      });
    });
  });
});
