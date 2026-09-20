import type { Server } from "node:http";
import { Test, TestingModule } from "@nestjs/testing";
import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { AppModule } from "../src/app.module.js";
import { configureApplication } from "../src/configure-application.js";

describe("Health Liveness (e2e)", () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configureApplication(app);
    await app.init();
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it("GET /health/live returns HTTP 200 with status=ok and service=procureflow-api", async () => {
    const server = app.getHttpServer() as Server;
    const response = await request(server).get("/health/live").expect(200);

    expect(response.headers["content-type"]).toMatch(/application\/json/);
    expect(response.body).toEqual({
      status: "ok",
      service: "procureflow-api",
    });
  });

  it("GET /health/ready returns HTTP 503 when database is unconfigured while liveness remains 200", async () => {
    const server = app.getHttpServer() as Server;
    const readyResponse = await request(server).get("/health/ready").expect(503);

    expect(readyResponse.headers["content-type"]).toMatch(/application\/json/);
    expect(readyResponse.body).toEqual({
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

    // Liveness remains independently healthy
    const liveResponse = await request(server).get("/health/live").expect(200);
    expect(liveResponse.body).toEqual({
      status: "ok",
      service: "procureflow-api",
    });
  });
});
