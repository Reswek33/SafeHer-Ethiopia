import { describe, it, expect } from "vitest";
import { createEmergencyDemo, emptyEmergency, emergencySchema, emergencyCategories, emergencyStatuses, emergencySupport, canContactEmergencySupport } from "./emergency-service";

const minimal = () => ({ ...emptyEmergency(), category: "physical", consent: true });
describe("Emergency demonstration safety", () => {
  it("requires consent", () => {
    expect(() => createEmergencyDemo({ ...minimal(), consent: false })).toThrow();
  });
  it("allows submission without registration or any personal or location details", () => {
    expect(createEmergencyDemo(minimal()).status).toBe("Submitted");
  });
  it("allows the four requested categories", () => {
    expect(emergencyCategories).toEqual(["physical", "sexual", "stalking", "other"]);
    for (const category of emergencyCategories) expect(emergencySchema.safeParse({ ...minimal(), category }).success).toBe(true);
    expect(emergencySchema.safeParse({ ...minimal(), category: "unknown" }).success).toBe(false);
  });
  it("does not notify responders or expose sensitive information in the receipt", () => {
    const receipt = createEmergencyDemo({ ...minimal(), description: "Sensitive details", location: "Private location", contactMethod: "email", contact: "person@example.org" });
    expect(receipt.notified).toBe(false);
    expect(receipt.demo).toBe(true);
    expect(Object.keys(receipt).sort()).toEqual(["demo", "notified", "reference", "status", "submittedAt"]);
    expect(receipt.reference).toMatch(/^SOS-DEMO-/);
    expect(Number.isNaN(Date.parse(receipt.submittedAt))).toBe(false);
  });
  it("keeps status Submitted and defines the requested future statuses without simulating response", () => {
    expect(emergencyStatuses).toEqual(["Submitted", "Received", "Assigned", "Assistance in Progress", "Resolved"]);
    expect(createEmergencyDemo(minimal()).status).toBe("Submitted");
  });
  it("defaults location sharing off", () => {
    expect(emptyEmergency().shareLocation).toBe(false);
    expect(emptyEmergency().coordinates).toBeNull();
  });
  it("rejects invalid and oversized input", () => {
    expect(emergencySchema.safeParse({ ...minimal(), description: "a".repeat(501) }).success).toBe(false);
    expect(emergencySchema.safeParse({ ...minimal(), location: "a".repeat(201) }).success).toBe(false);
    expect(emergencySchema.safeParse({ ...minimal(), contactMethod: "email", contact: "not-email" }).success).toBe(false);
    expect(emergencySchema.safeParse({ ...minimal(), coordinates: { latitude: 100, longitude: 0 } }).success).toBe(false);
  });
  it("never makes fictional or unverified contacts callable", () => {
    expect(emergencySupport.every(entry => entry.fictional && !entry.verified && entry.phone === null)).toBe(true);
    for (const entry of emergencySupport) expect(canContactEmergencySupport(entry)).toBe(false);
    const real = { id: "test", name: "Test only", type: "Medical care" as const, description: "Fixture", fictional: false, verified: true, phone: "+12345678" };
    expect(canContactEmergencySupport(real)).toBe(true);
    expect(canContactEmergencySupport({ ...real, verified: false })).toBe(false);
    expect(canContactEmergencySupport({ ...real, fictional: true })).toBe(false);
  });
});