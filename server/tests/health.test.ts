import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import type { DatabaseStatus } from "../src/lib/db-health.js";
import { MemoryStore } from "./helpers/memoryStore.js";

const appWith = (status: DatabaseStatus) =>
  createApp({ checkDatabase: async () => status, store: new MemoryStore() });
const healthy: DatabaseStatus = { database: "up", migrations: "applied" };

describe("health endpoints", () => {
  it("GET /api/v1/health reports the process is alive without touching the database", async () => {
    const res = await request(appWith({ database: "down", migrations: "unknown" })).get("/api/v1/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
  });

  it("GET /health works as a root-level probe", async () => {
    const res = await request(appWith(healthy)).get("/health");
    expect(res.status).toBe(200);
  });

  it("GET /api/v1/health/ready is 200 when the database is up and migrated", async () => {
    const res = await request(appWith(healthy)).get("/api/v1/health/ready");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ready", database: "up", migrations: "applied" });
  });

  it("is 503 when the database is down, without leaking details", async () => {
    const res = await request(appWith({ database: "down", migrations: "unknown" })).get("/api/v1/health/ready");
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ status: "unavailable", database: "down", migrations: "unknown" });
  });

  it("is 503 when migrations have not been applied", async () => {
    const res = await request(appWith({ database: "up", migrations: "pending" })).get("/api/v1/health/ready");
    expect(res.status).toBe(503);
    expect(res.body.migrations).toBe("pending");
  });
});

describe("API safety defaults", () => {
  it("does not reveal the framework and disables caching", async () => {
    const res = await request(appWith(healthy)).get("/api/v1/health");
    expect(res.headers["x-powered-by"]).toBeUndefined();
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.headers["x-request-id"]).toBeTruthy();
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
  });

  it("returns a JSON 404 for unknown routes", async () => {
    const res = await request(appWith(healthy)).get("/api/v1/nothing-here");
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });

  it("returns 400 for malformed JSON without echoing the body", async () => {
    const res = await request(appWith(healthy))
      .post("/api/v1/health")
      .set("Content-Type", "application/json")
      .send('{"secret": ');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("INVALID_JSON");
    expect(JSON.stringify(res.body)).not.toContain("secret");
  });

  it("allows the configured frontend origin and no other", async () => {
    const allowed = await request(appWith(healthy))
      .get("/api/v1/health")
      .set("Origin", "http://localhost:8081");
    expect(allowed.headers["access-control-allow-origin"]).toBe("http://localhost:8081");
    expect(allowed.headers["access-control-allow-credentials"]).toBe("true");

    const blocked = await request(appWith(healthy))
      .get("/api/v1/health")
      .set("Origin", "https://evil.example");
    expect(blocked.headers["access-control-allow-origin"]).toBeUndefined();
  });
});
