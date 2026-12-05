import request from "supertest";
import type { Express } from "express";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { MemoryStore } from "./helpers/memoryStore.js";

const ORIGIN = "http://localhost:8081";
const ADMIN = { email: "admin@test.example", password: "AdminPassword!123" };
const ORG_A = { email: "a@test.example", password: "OrgAPassword!1234" };
const ORG_B = { email: "b@test.example", password: "OrgBPassword!1234" };
const healthy = async () => ({ database: "up" as const, migrations: "applied" as const });

async function setup(loginRateLimit?: { windowMs: number; max: number }) {
  const store = new MemoryStore();
  const orgA = store.addOrganization("Org A", "a");
  const orgB = store.addOrganization("Org B", "b");
  await store.addUser({ ...ADMIN, role: "ADMIN" });
  await store.addUser({ ...ORG_A, role: "ORGANIZATION", organizationId: orgA.id });
  await store.addUser({ ...ORG_B, role: "ORGANIZATION", organizationId: orgB.id });
  const app = createApp({
    checkDatabase: healthy,
    store,
    ...(loginRateLimit ? { loginRateLimit } : {}),
  });
  return { app, store, orgA, orgB };
}

async function signIn(app: Express, creds: { email: string; password: string }) {
  const agent = request.agent(app);
  const res = await agent.post("/api/auth/login").set("Origin", ORIGIN).send(creds);
  return { agent, res, csrf: res.body.csrfToken as string };
}

const cookieHeader = (res: request.Response) => {
  const raw = res.headers["set-cookie"];
  return Array.isArray(raw) ? raw.join("; ") : (raw ?? "");
};

describe("POST /api/auth/login", () => {
  it("signs in, sets a hardened session cookie and never returns the password hash", async () => {
    const { app, store } = await setup();
    const { res } = await signIn(app, ADMIN);
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ email: ADMIN.email, role: "ADMIN", organization: null });
    expect(typeof res.body.csrfToken).toBe("string");
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|argon2/);

    const cookie = cookieHeader(res);
    expect(cookie).toContain("safeher_session=");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Path=/");

    // Only a hash of the session token is stored, never the token itself.
    const token = /safeher_session=([^;]+)/.exec(cookie)?.[1] ?? "";
    expect(token.length).toBeGreaterThan(30);
    expect(store.sessions).toHaveLength(1);
    expect(store.sessions[0]?.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(store.sessions[0]?.tokenHash).not.toBe(token);
  });

  it("stores passwords as Argon2id hashes, never plain text", async () => {
    const { store } = await setup();
    for (const user of store.users) {
      expect(user.passwordHash).toMatch(/^\$argon2id\$/);
      expect(user.passwordHash).not.toContain("Password");
    }
  });

  it("gives identical answers for a wrong password and an unknown account", async () => {
    const { app } = await setup();
    const wrong = await request(app).post("/api/auth/login").send({ email: ADMIN.email, password: "wrong-password" });
    const unknown = await request(app).post("/api/auth/login").send({ email: "nobody@test.example", password: "wrong-password" });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body).toEqual(unknown.body);
    expect(wrong.body.error.code).toBe("INVALID_CREDENTIALS");
  });

  it("validates input and never echoes submitted values", async () => {
    const { app } = await setup();
    const res = await request(app).post("/api/auth/login").send({ email: "not-an-email", password: "" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(JSON.stringify(res.body)).not.toContain("not-an-email");
    const empty = await request(app).post("/api/auth/login").send({});
    expect(empty.status).toBe(400);
  });

  it("locks the account after repeated wrong passwords, even for the right password", async () => {
    const { app } = await setup();
    for (let i = 0; i < 5; i += 1) {
      const res = await request(app).post("/api/auth/login").send({ email: ORG_A.email, password: "wrong-password" });
      expect(res.status).toBe(401);
    }
    const locked = await request(app).post("/api/auth/login").send(ORG_A);
    expect(locked.status).toBe(401);
    expect(locked.body.error.code).toBe("INVALID_CREDENTIALS");
  });

  it("rate-limits repeated failed attempts from one client", async () => {
    const { app } = await setup({ windowMs: 60_000, max: 3 });
    for (let i = 0; i < 3; i += 1) {
      const res = await request(app).post("/api/auth/login").send({ email: "x@test.example", password: "wrong-password" });
      expect(res.status).toBe(401);
    }
    const limited = await request(app).post("/api/auth/login").send(ADMIN);
    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe("RATE_LIMITED");
  });

  it("rejects sign-in from an untrusted origin", async () => {
    const { app } = await setup();
    const res = await request(app).post("/api/auth/login").set("Origin", "https://evil.example").send(ADMIN);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("ORIGIN_NOT_ALLOWED");
  });

  it("refuses disabled accounts", async () => {
    const { app, store } = await setup();
    const user = store.users.find((u) => u.email === ORG_A.email);
    if (user) user.status = "DISABLED";
    const res = await request(app).post("/api/auth/login").send(ORG_A);
    expect(res.status).toBe(401);
  });
});

describe("GET /api/auth/me and sessions", () => {
  it("requires a session", async () => {
    const { app } = await setup();
    const res = await request(app).get("/api/auth/me");
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("returns the signed-in account without sensitive fields", async () => {
    const { app, orgA } = await setup();
    const { agent, csrf } = await signIn(app, ORG_A);
    const res = await agent.get("/api/auth/me");
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({
      email: ORG_A.email,
      role: "ORGANIZATION",
      organization: { id: orgA.id, slug: "a", name: "Org A" },
    });
    expect(res.body.csrfToken).toBe(csrf);
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|argon2|failedLogin|lockedUntil/);
  });

  it("rejects expired sessions and removes them", async () => {
    const { app, store } = await setup();
    const { agent } = await signIn(app, ADMIN);
    const session = store.sessions[0];
    if (session) session.expiresAt = new Date(Date.now() - 1000);
    expect((await agent.get("/api/auth/me")).status).toBe(401);
    expect(store.sessions).toHaveLength(0);
  });

  it("rejects sessions that were idle too long", async () => {
    const { app, store } = await setup();
    const { agent } = await signIn(app, ADMIN);
    const session = store.sessions[0];
    if (session) session.lastSeenAt = new Date(Date.now() - 3 * 3_600_000);
    expect((await agent.get("/api/auth/me")).status).toBe(401);
  });

  it("ends the session of an account that is disabled afterwards", async () => {
    const { app, store } = await setup();
    const { agent } = await signIn(app, ORG_A);
    const user = store.users.find((u) => u.email === ORG_A.email);
    if (user) user.status = "DISABLED";
    expect((await agent.get("/api/auth/me")).status).toBe(401);
  });
});

describe("POST /api/auth/logout", () => {
  it("needs the CSRF token, then invalidates the session for good", async () => {
    const { app } = await setup();
    const { agent, res: loginRes, csrf } = await signIn(app, ORG_A);
    const savedCookie = cookieHeader(loginRes);

    const noToken = await agent.post("/api/auth/logout").set("Origin", ORIGIN);
    expect(noToken.status).toBe(403);
    expect((await agent.get("/api/auth/me")).status).toBe(200);

    const out = await agent.post("/api/auth/logout").set("Origin", ORIGIN).set("X-CSRF-Token", csrf);
    expect(out.status).toBe(204);
    expect((await agent.get("/api/auth/me")).status).toBe(401);

    // Replaying the old cookie must not work.
    const replay = await request(app).get("/api/auth/me").set("Cookie", savedCookie.split(";")[0] ?? "");
    expect(replay.status).toBe(401);
  });

  it("is harmless when nobody is signed in", async () => {
    const { app } = await setup();
    const res = await request(app).post("/api/auth/logout").set("Origin", ORIGIN);
    expect(res.status).toBe(204);
  });
});

describe("POST /api/auth/change-password", () => {
  const newPassword = "A-Brand-New-Passphrase-77";

  it("requires sign-in and the CSRF token", async () => {
    const { app } = await setup();
    const anon = await request(app).post("/api/auth/change-password").send({ currentPassword: ORG_A.password, newPassword });
    expect(anon.status).toBe(401);

    const { agent } = await signIn(app, ORG_A);
    const noCsrf = await agent
      .post("/api/auth/change-password")
      .set("Origin", ORIGIN)
      .send({ currentPassword: ORG_A.password, newPassword });
    expect(noCsrf.status).toBe(403);
    expect(noCsrf.body.error.code).toBe("CSRF_INVALID");
  });

  it("validates the new password and checks the current one", async () => {
    const { app } = await setup();
    const { agent, csrf } = await signIn(app, ORG_A);
    const post = (body: object) =>
      agent.post("/api/auth/change-password").set("Origin", ORIGIN).set("X-CSRF-Token", csrf).send(body);

    expect((await post({ currentPassword: ORG_A.password, newPassword: "short" })).status).toBe(400);
    expect((await post({ currentPassword: ORG_A.password, newPassword: ORG_A.password })).status).toBe(400);
    const wrongCurrent = await post({ currentPassword: "not-my-password", newPassword });
    expect(wrongCurrent.status).toBe(400);
    expect(wrongCurrent.body.error.code).toBe("INVALID_CURRENT_PASSWORD");
  });

  it("changes the password, keeps this session and signs out other devices", async () => {
    const { app } = await setup();
    const first = await signIn(app, ORG_A);
    const second = await signIn(app, ORG_A);

    const res = await first.agent
      .post("/api/auth/change-password")
      .set("Origin", ORIGIN)
      .set("X-CSRF-Token", first.csrf)
      .send({ currentPassword: ORG_A.password, newPassword });
    expect(res.status).toBe(200);

    expect((await first.agent.get("/api/auth/me")).status).toBe(200);
    expect((await second.agent.get("/api/auth/me")).status).toBe(401);
    expect((await request(app).post("/api/auth/login").send(ORG_A)).status).toBe(401);
    expect((await request(app).post("/api/auth/login").send({ email: ORG_A.email, password: newPassword })).status).toBe(200);
  });
});

describe("role-based authorization and data isolation", () => {
  it("blocks unauthenticated access to private routes", async () => {
    const { app } = await setup();
    expect((await request(app).get("/api/admin/organizations")).status).toBe(401);
    expect((await request(app).get("/api/org/profile")).status).toBe(401);
  });

  it("keeps organization accounts out of administrator routes", async () => {
    const { app } = await setup();
    const { agent } = await signIn(app, ORG_A);
    const res = await agent.get("/api/admin/organizations");
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("FORBIDDEN");
  });

  it("keeps administrators out of organization-only routes", async () => {
    const { app } = await setup();
    const { agent } = await signIn(app, ADMIN);
    expect((await agent.get("/api/org/profile")).status).toBe(403);
  });

  it("lets administrators list organization accounts without secrets", async () => {
    const { app } = await setup();
    const { agent } = await signIn(app, ADMIN);
    const res = await agent.get("/api/admin/organizations");
    expect(res.status).toBe(200);
    expect(res.body.organizations).toHaveLength(2);
    expect(res.body.organizations[0].accounts[0]).toHaveProperty("email");
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|argon2|tokenHash|csrf/);
  });

  it("only ever shows an organization its own data, even when another id is requested", async () => {
    const { app, orgA, orgB } = await setup();
    const { agent } = await signIn(app, ORG_A);
    const res = await agent.get(`/api/org/profile?organizationId=${orgB.id}`);
    expect(res.status).toBe(200);
    expect(res.body.organization.id).toBe(orgA.id);
    expect(JSON.stringify(res.body)).not.toContain(orgB.id);
    expect(JSON.stringify(res.body)).not.toContain("Org B");
  });
});

describe("privacy: confidential data is not reachable by staff", () => {
  const confidentialPaths = [
    "/api/reports",
    "/api/admin/reports",
    "/api/org/reports",
    "/api/emergency/requests",
    "/api/admin/emergency-requests",
    "/api/org/emergency-requests",
  ];

  it.each([["admin", ADMIN], ["organization", ORG_A]] as const)(
    "exposes no report or emergency-content endpoint to the %s role",
    async (_name, creds) => {
      const { app } = await setup();
      const { agent } = await signIn(app, creds);
      for (const path of confidentialPaths) {
        const res = await agent.get(path);
        expect(res.status, path).toBe(404);
      }
    },
  );
});

describe("audit trail", () => {
  it("records sign-in events without passwords or contact details", async () => {
    const { app, store } = await setup();
    await request(app).post("/api/auth/login").send({ email: ORG_A.email, password: "wrong-password" });
    await signIn(app, ORG_A);
    const actions = store.audit.map((entry) => entry.action);
    expect(actions).toContain("auth.login.failed");
    expect(actions).toContain("auth.login.success");
    const serialized = JSON.stringify(store.audit);
    expect(serialized).not.toContain(ORG_A.password);
    expect(serialized).not.toContain("wrong-password");
    expect(serialized).not.toContain(ORG_A.email);
  });
});
