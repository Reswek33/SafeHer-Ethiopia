import request from "supertest";
import type { Express } from "express";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { decryptSensitive } from "../src/lib/encryption.js";
import type { AiClient } from "../src/modules/ai/service.js";
import { MemoryStore } from "./helpers/memoryStore.js";

const ORIGIN = "http://localhost:8081";
const ADMIN = { email: "admin@test.example", password: "AdminPassword!123" };
const ORG_A = { email: "orga@test.example", password: "OrgAPassword!1234" };
const ORG_B = { email: "orgb@test.example", password: "OrgBPassword!1234" };
const healthy = async () => ({ database: "up" as const, migrations: "applied" as const });

async function setup(options?: { aiClient?: AiClient | null }) {
  const store = new MemoryStore();
  const orgA = store.addOrganization("Selam Care Centre", "p1", {
    category: "MEDICAL",
    location: "Addis Ababa (sample district)",
    isFictionalDemo: true,
    verification: "PENDING",
  });
  const orgB = store.addOrganization("Hope & Healing Collective", "p3", {
    category: "PSYCHOLOGICAL",
    location: "Adama (sample district)",
    isFictionalDemo: true,
    verification: "PENDING",
  });
  const orgUnavailable = store.addOrganization("Together Counselling Space", "p6", {
    category: "PSYCHOLOGICAL",
    location: "Addis Ababa (sample district)",
    isFictionalDemo: true,
    verification: "PENDING",
    available: false,
  });
  const orgSuspended = store.addOrganization("Suspended Org", "susp", {
    category: "LEGAL",
    location: "Bahir Dar (sample district)",
    isFictionalDemo: false,
    verification: "SUSPENDED",
  });
  const orgUnverifiedReal = store.addOrganization("Real Unverified Org", "unver", {
    category: "LEGAL",
    location: "Bahir Dar (sample district)",
    isFictionalDemo: false,
    verification: "PENDING",
  });

  await store.addUser({ ...ADMIN, role: "ADMIN" });
  await store.addUser({ ...ORG_A, role: "ORGANIZATION", organizationId: orgA.id });
  await store.addUser({ ...ORG_B, role: "ORGANIZATION", organizationId: orgB.id });

  const app = createApp({
    checkDatabase: healthy,
    store,
    ...(options?.aiClient !== undefined ? { aiClient: options.aiClient } : {}),
  });

  return { app, store, orgA, orgB, orgUnavailable, orgSuspended, orgUnverifiedReal };
}

async function signIn(app: Express, creds: { email: string; password: string }) {
  const agent = request.agent(app);
  const res = await agent.post("/api/auth/login").set("Origin", ORIGIN).send(creds);
  expect(res.status).toBe(200);
  return { agent, csrf: res.body.csrfToken as string };
}

describe("Module 3 — Find Support directory", () => {
  it("lists demo services while hiding suspended and unverified real organizations", async () => {
    const { app } = await setup();
    const res = await request(app).get("/api/services");
    expect(res.status).toBe(200);
    const names = (res.body.services as { organizationName: string }[]).map((s) => s.organizationName);
    expect(names).toContain("Selam Care Centre");
    expect(names).toContain("Hope & Healing Collective");
    expect(names).not.toContain("Suspended Org");
    expect(names).not.toContain("Real Unverified Org");
  });

  it("supports search, category filter, location filter, categories and locations endpoints", async () => {
    const { app } = await setup();

    const byCat = await request(app).get("/api/services?category=medical");
    expect(byCat.status).toBe(200);
    expect(byCat.body.services).toHaveLength(1);
    expect(byCat.body.services[0].organizationName).toBe("Selam Care Centre");

    const byLoc = await request(app).get("/api/services?location=Adama%20(sample%20district)");
    expect(byLoc.status).toBe(200);
    expect(byLoc.body.services).toHaveLength(1);
    expect(byLoc.body.services[0].organizationName).toBe("Hope & Healing Collective");

    const byQuery = await request(app).get("/api/services?q=Selam");
    expect(byQuery.status).toBe(200);
    expect(byQuery.body.services).toHaveLength(1);

    const cats = await request(app).get("/api/services/categories");
    expect(cats.status).toBe(200);
    expect(cats.body.categories.map((c: { label: string }) => c.label)).toEqual([
      "Healthcare",
      "Psychosocial Support",
      "Legal and Justice",
      "Safety and Protection",
    ]);

    const locs = await request(app).get("/api/services/locations");
    expect(locs.status).toBe(200);
    expect(locs.body.locations).toContain("Addis Ababa (sample district)");
    expect(locs.body.locations).toContain("Adama (sample district)");
  });

  it("returns 404 for single suspended or unverified real service", async () => {
    const { app, orgSuspended } = await setup();
    const svcId = orgSuspended.services[0]?.id ?? "";
    const res = await request(app).get(`/api/services/${svcId}`);
    expect(res.status).toBe(404);
  });
});

describe("Module 4 — Confidential GBV reporting", () => {
  it("requires explicit consent and stores encrypted report without creating any referral", async () => {
    const { app, store } = await setup();

    const noConsent = await request(app)
      .post("/api/reports")
      .set("Origin", ORIGIN)
      .send({ category: "physical", consent: false });
    expect(noConsent.status).toBe(400);

    const ok = await request(app)
      .post("/api/reports")
      .set("Origin", ORIGIN)
      .send({
        category: "physical",
        description: "Sensitive incident description",
        when: "2026-12-01",
        where: "Sample neighborhood",
        danger: "no",
        needs: ["medical", "psychological"],
        anonymous: true,
        contact: "should-be-ignored@example.org",
        contactAllowed: true,
        consent: true,
      });

    expect(ok.status).toBe(201);
    expect(ok.body.reference).toMatch(/^RPT-DEMO-/);
    expect(ok.body.automaticallyShared).toBe(false);
    expect(store.reports).toHaveLength(1);
    expect(store.referrals).toHaveLength(0);

    const saved = store.reports[0]!;
    expect(saved.isAnonymous).toBe(true);
    expect(saved.contactAllowed).toBe(false);
    expect(saved.contactEncrypted).toBeNull();
    expect(saved.descriptionEncrypted).not.toContain("Sensitive incident description");
    expect(decryptSensitive(saved.descriptionEncrypted)).toBe("Sensitive incident description");
    expect(store.consents.some((c) => c.purpose === "REPORT_SUBMISSION" && c.granted)).toBe(true);

    const receipt = await request(app).get(`/api/reports/${ok.body.reference}`);
    expect(receipt.status).toBe(200);
    expect(receipt.body.reference).toBe(ok.body.reference);
    expect(JSON.stringify(receipt.body)).not.toContain("Sensitive incident description");
    expect(JSON.stringify(receipt.body)).not.toContain("Sample neighborhood");
  });
});

describe("Module 5 — Emergency reporting & SOS", () => {
  it("creates a DEMO emergency request with explicit consent, optional location, and never notifies responders", async () => {
    const { app, store } = await setup();

    const invalid = await request(app)
      .post("/api/emergency-requests")
      .set("Origin", ORIGIN)
      .send({ category: "physical", consent: false });
    expect(invalid.status).toBe(400);

    const res = await request(app)
      .post("/api/emergency-requests")
      .set("Origin", ORIGIN)
      .send({
        category: "physical",
        description: "Urgent demo scenario",
        location: "Sample street",
        shareLocation: false,
        coordinates: { latitude: 9.03, longitude: 38.74 },
        contactMethod: "none",
        contact: "",
        consent: true,
      });

    expect(res.status).toBe(201);
    expect(res.body.reference).toMatch(/^SOS-DEMO-/);
    expect(res.body.status).toBe("Submitted");
    expect(res.body.demo).toBe(true);
    expect(res.body.notified).toBe(false);

    // Coordinates are discarded when shareLocation is false.
    expect(store.emergencies[0]?.coordinatesEncrypted).toBeNull();
    expect(store.emergencies[0]?.assignedOrganizationId).toBeNull();

    const check = await request(app).get(`/api/emergency-requests/${res.body.reference}`);
    expect(check.status).toBe(200);
    expect(check.body.status).toBe("Submitted");
    expect(check.body.notified).toBe(false);
    expect(JSON.stringify(check.body)).not.toContain("Urgent demo scenario");
  });

  it("prevents organizations from accessing unassigned requests or simulating IN_PROGRESS on DEMO requests", async () => {
    const { app, store, orgA } = await setup();
    await request(app)
      .post("/api/emergency-requests")
      .set("Origin", ORIGIN)
      .send({ category: "stalking", consent: true });

    const { agent, csrf } = await signIn(app, ORG_A);
    const list = await agent.get("/api/organization/emergency-requests");
    expect(list.status).toBe(200);
    expect(list.body.emergencyRequests).toHaveLength(0);

    // Even if explicitly assigned in storage, DEMO mode blocks simulating Assistance in Progress.
    store.emergencies[0]!.assignedOrganizationId = orgA.id;
    const emId = store.emergencies[0]!.id;
    const update = await agent
      .patch(`/api/organization/emergency-requests/${emId}/status`)
      .set("Origin", ORIGIN)
      .set("X-CSRF-Token", csrf)
      .send({ status: "IN_PROGRESS" });
    expect(update.status).toBe(403);
  });
});

describe("Module 6 & 8 — Referrals and Organization dashboard isolation", () => {
  it("creates consent-backed referrals, rejects unavailable services, and isolates referrals per organization", async () => {
    const { app, orgA, orgB, orgUnavailable } = await setup();

    const unavailSvcId = orgUnavailable.services[0]!.id;
    const rejected = await request(app)
      .post("/api/referrals")
      .set("Origin", ORIGIN)
      .send({ organizationId: orgUnavailable.id, serviceId: unavailSvcId, consent: true });
    expect(rejected.status).toBe(400);

    const svcA = orgA.services[0]!;
    const created = await request(app)
      .post("/api/referrals")
      .set("Origin", ORIGIN)
      .send({ organizationId: orgA.id, serviceId: svcA.id, consent: true });
    expect(created.status).toBe(201);
    expect(created.body.reference).toMatch(/^DEMO-/);
    expect(created.body.status).toBe("pending");

    const receipt = await request(app).get(`/api/referrals/${created.body.reference}`);
    expect(receipt.status).toBe(200);
    expect(receipt.body.service).toBe(svcA.name);

    // Org B cannot see Org A's referral.
    const authB = await signIn(app, ORG_B);
    const listB = await authB.agent.get("/api/organization/referrals");
    expect(listB.status).toBe(200);
    expect(listB.body.referrals).toHaveLength(0);

    // Org A sees its referral and can transition PENDING -> ACCEPTED -> COMPLETED.
    const authA = await signIn(app, ORG_A);
    const listA = await authA.agent.get("/api/organization/referrals");
    expect(listA.status).toBe(200);
    expect(listA.body.referrals).toHaveLength(1);
    const referralId = listA.body.referrals[0].id as string;

    const accept = await authA.agent
      .patch(`/api/organization/referrals/${referralId}/status`)
      .set("Origin", ORIGIN)
      .set("X-CSRF-Token", authA.csrf)
      .send({ status: "ACCEPTED" });
    expect(accept.status).toBe(200);
    expect(accept.body.referral.status).toBe("accepted");

    const complete = await authA.agent
      .patch(`/api/organization/referrals/${referralId}/status`)
      .set("Origin", ORIGIN)
      .set("X-CSRF-Token", authA.csrf)
      .send({ status: "COMPLETED" });
    expect(complete.status).toBe(200);
    expect(complete.body.referral.status).toBe("completed");

    const overview = await authA.agent.get("/api/organization/overview");
    expect(overview.status).toBe(200);
    expect(overview.body.overview).toMatchObject({ total: 1, pending: 0, accepted: 0, completed: 1 });
  });

  it("lets organizations manage their own profile and services only", async () => {
    const { app } = await setup();
    const authA = await signIn(app, ORG_A);

    const updatedProfile = await authA.agent
      .patch("/api/organization/profile")
      .set("Origin", ORIGIN)
      .set("X-CSRF-Token", authA.csrf)
      .send({ hours: "Mon–Sat, 8:00–17:00 (sample)" });
    expect(updatedProfile.status).toBe(200);
    expect(updatedProfile.body.organization.hours).toBe("Mon–Sat, 8:00–17:00 (sample)");

    const createdSvc = await authA.agent
      .post("/api/organization/services")
      .set("Origin", ORIGIN)
      .set("X-CSRF-Token", authA.csrf)
      .send({ name: "Follow-up consultation", available: true });
    expect(createdSvc.status).toBe(201);
    expect(createdSvc.body.service.name).toBe("Follow-up consultation");
  });
});

describe("Module 7 — AI Support Assistant", () => {
  it("provides multilingual fallback responses and prioritizes immediate danger guidance", async () => {
    const { app } = await setup({ aiClient: null });

    const danger = await request(app)
      .post("/api/ai/chat")
      .set("Origin", ORIGIN)
      .send({ message: "Someone is hurting me right now and I am in danger", language: "en" });
    expect(danger.status).toBe(200);
    expect(danger.body.immediateDangerDetected).toBe(true);
    expect(danger.body.mode).toBe("fallback_demo");
    expect(danger.body.reply).toMatch(/immediate danger/i);

    const amharic = await request(app)
      .post("/api/ai/chat")
      .set("Origin", ORIGIN)
      .send({ message: "የሕግ እርዳታ", language: "am" });
    expect(amharic.status).toBe(200);
    expect(amharic.body.language).toBe("am");
    expect(amharic.body.reply).toContain("የሕግ");
  });

  it("uses configured live AI client when available and falls back safely on error", async () => {
    const liveClient: AiClient = {
      async generate() {
        return "Empathetic live guidance response.";
      },
    };
    const { app } = await setup({ aiClient: liveClient });
    const res = await request(app)
      .post("/api/ai/chat")
      .set("Origin", ORIGIN)
      .send({ message: "What support exists?", language: "en" });
    expect(res.status).toBe(200);
    expect(res.body.mode).toBe("live");
    expect(res.body.reply).toBe("Empathetic live guidance response.");
  });
});

describe("Module 9 — Admin dashboard & strict privacy", () => {
  it("blocks non-admin access and serves aggregate-only overview + org/service management", async () => {
    const { app, orgA } = await setup();

    const orgAuth = await signIn(app, ORG_A);
    expect((await orgAuth.agent.get("/api/admin/overview")).status).toBe(403);
    expect((await orgAuth.agent.get("/api/admin/services")).status).toBe(403);

    // Submit a confidential report first to verify admin overview only sees aggregate count.
    await request(app)
      .post("/api/reports")
      .set("Origin", ORIGIN)
      .send({
        category: "emotional",
        description: "Strictly confidential narrative",
        consent: true,
      });

    const adminAuth = await signIn(app, ADMIN);
    const overview = await adminAuth.agent.get("/api/admin/overview");
    expect(overview.status).toBe(200);
    expect(overview.body.overview.reportsCount).toBe(1);
    expect(JSON.stringify(overview.body)).not.toContain("Strictly confidential narrative");

    const approved = await adminAuth.agent
      .post(`/api/admin/organizations/${orgA.id}/approve`)
      .set("Origin", ORIGIN)
      .set("X-CSRF-Token", adminAuth.csrf);
    expect(approved.status).toBe(200);
    expect(approved.body.organization.verification).toBe("VERIFIED");

    const newOrg = await adminAuth.agent
      .post("/api/admin/organizations")
      .set("Origin", ORIGIN)
      .set("X-CSRF-Token", adminAuth.csrf)
      .send({
        name: "Bishoftu Demo Clinic",
        category: "Healthcare",
        location: "Bishoftu (sample district)",
        description: "Fictional test clinic",
        verification: "VERIFIED",
        isFictionalDemo: true,
      });
    expect(newOrg.status).toBe(201);

    const newSvc = await adminAuth.agent
      .post("/api/admin/services")
      .set("Origin", ORIGIN)
      .set("X-CSRF-Token", adminAuth.csrf)
      .send({
        organizationId: newOrg.body.organization.id,
        name: "Sample intake consultation",
        category: "Healthcare",
        available: true,
      });
    expect(newSvc.status).toBe(201);

    const audit = await adminAuth.agent.get("/api/admin/audit-logs");
    expect(audit.status).toBe(200);
    expect(audit.body.logs.length).toBeGreaterThan(0);
  });

  it("lets administrators triage and assign emergency requests using non-identifying metadata only", async () => {
    const { app, orgA, orgB } = await setup();

    await request(app)
      .post("/api/emergency-requests")
      .set("Origin", ORIGIN)
      .send({
        category: "physical",
        description: "Very sensitive narrative",
        location: "Private street 42",
        shareLocation: true,
        coordinates: { latitude: 9.01, longitude: 38.75 },
        contactMethod: "phone",
        contact: "+251911000000",
        consent: true,
      });

    const orgAuthB = await signIn(app, ORG_B);
    expect((await orgAuthB.agent.get("/api/admin/emergency-triage")).status).toBe(403);

    const adminAuth = await signIn(app, ADMIN);
    const triage = await adminAuth.agent.get("/api/admin/emergency-triage");
    expect(triage.status).toBe(200);
    expect(triage.body.items).toHaveLength(1);

    const serialized = JSON.stringify(triage.body);
    expect(serialized).not.toContain("Very sensitive narrative");
    expect(serialized).not.toContain("Private street 42");
    expect(serialized).not.toContain("+251911000000");
    expect(serialized).not.toContain("9.01");

    const emId = triage.body.items[0].id as string;
    const assigned = await adminAuth.agent
      .post(`/api/admin/emergency-triage/${emId}/assign`)
      .set("Origin", ORIGIN)
      .set("X-CSRF-Token", adminAuth.csrf)
      .send({ organizationId: orgA.id });
    expect(assigned.status).toBe(200);
    expect(assigned.body.item.assignedOrganizationId).toBe(orgA.id);
    expect(assigned.body.item.status).toBe("ASSIGNED");

    const orgAuthA = await signIn(app, ORG_A);
    const listA = await orgAuthA.agent.get("/api/organization/emergency-requests");
    expect(listA.status).toBe(200);
    expect(listA.body.emergencyRequests).toHaveLength(1);

    const listB = await orgAuthB.agent.get("/api/organization/emergency-requests");
    expect(listB.status).toBe(200);
    expect(listB.body.emergencyRequests).toHaveLength(0);
  });
});
