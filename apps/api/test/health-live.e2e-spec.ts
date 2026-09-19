import type { Server } from "node:http";
import { Test, TestingModule } from "@nestjs/testing";
import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { AppModule } from "../src/app.module.js";

describe("Health Liveness (e2e)", () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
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

  it("GET /health/ready does NOT exist (HTTP 404)", async () => {
    const server = app.getHttpServer() as Server;
    await request(server).get("/health/ready").expect(404);
  });
});
