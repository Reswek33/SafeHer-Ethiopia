import { describe, expect, it } from "vitest";
import { emptyReport, makeReferral, maySubmit, mockGuidance, providers } from "./demo-service";
import { translate } from "./i18n";
describe("Survivor-controlled demonstration rules", () => {
  it("requires consent before submitting a report", () => {
    expect(maySubmit(false)).toBe(false);
    expect(maySubmit(true)).toBe(true);
  });
  it("does not require incident details or identifying information", () => {
    expect(emptyReport()).toEqual({
      category: "",
      description: "",
      when: "",
      where: "",
      danger: "",
      needs: [],
      anonymous: true,
      contact: "",
      contactAllowed: false,
    });
  });
  it("requires informed consent for a referral", () => {
    const provider = providers[0];
    if (!provider) throw new Error("Missing fixture");
    expect(() => makeReferral(provider, "Medical consultation", false)).toThrow(
      "Informed consent is required.",
    );
  });
  it("shares only reference, provider, service, status and date, not survivor information", () => {
    const provider = providers[0];
    if (!provider) throw new Error("Missing fixture");
    const referral = makeReferral(provider, "Medical consultation", true);
    expect(Object.keys(referral).sort()).toEqual(["date", "id", "providerId", "service", "status"]);
    expect(referral.providerId).toBe("p1");
    expect(referral.status).toBe("pending");
  });
  it("does not allow referrals to unavailable services", () => {
    const provider = providers.find((p) => p.id === "p6");
    if (!provider) throw new Error("Missing fixture");
    expect(() => makeReferral(provider, "Counselling session", true)).toThrow(
      "Select an available service.",
    );
  });
  it("never treats fictional providers as verified at startup", () => {
    expect(providers.map((p) => p.demoVerified)).toEqual([
      false,
      false,
      false,
      false,
      false,
      false,
    ]);
    expect(providers.every((p) => p.contact === "Not available — fictional provider")).toBe(true);
  });
  it("prioritizes emergency guidance over a legal assistance request", () => {
    expect(mockGuidance("I am in immediate danger and need legal help", "en")).toBe(
      translate("danger", "en"),
    );
  });
  it("returns actual Amharic guidance", () => {
    expect(mockGuidance("የሕግ እርዳታ", "am")).toBe(translate("aiLegal", "am"));
    expect(mockGuidance("የሕግ እርዳታ", "am")).not.toBe(translate("aiLegal", "en"));
  });
  it("returns actual Afaan Oromoo guidance", () => {
    expect(mockGuidance("Gargaarsa seeraa", "om")).toBe(translate("aiLegal", "om"));
    expect(mockGuidance("Gargaarsa seeraa", "om")).not.toBe(translate("aiLegal", "en"));
  });
});
