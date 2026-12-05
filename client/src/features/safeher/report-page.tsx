import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, ArrowLeft, Check, ShieldCheck, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ApiError, submitReportApi } from "./api-client";
import { useSafeHer } from "./context";
import { emptyReport, maySubmit } from "./demo-service";
import { Notice, PageIntro } from "./shared";
import type { CopyKey } from "./i18n";

const incidentKeys = [
  "physical",
  "sexual",
  "domestic",
  "emotional",
  "economic",
  "digital",
  "harmful",
  "other",
] as const;
const needsKeys = ["medical", "legal", "psychological", "shelter", "emergency", "other"] as const;
const steps = ["category", "information", "needs", "preferences", "review"] as const;

export function ReportPage() {
  const { t, language } = useSafeHer();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState(emptyReport);
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [reference, setReference] = useState("");
  const [done, setDone] = useState(false);

  const stepKey = steps[step] ?? "category";

  function next() {
    setStep((v) => Math.min(v + 1, 4));
    window.scrollTo({ top: 200, behavior: "smooth" });
  }

  async function submit() {
    if (!maySubmit(consent) || submitting) return;
    setSubmitting(true);
    setError("");
    try {
      const receipt = await submitReportApi({
        ...draft,
        consent: true,
        language,
      });
      setReference(receipt.reference);
      setDraft(emptyReport());
      setConsent(false);
      setDone(true);
      window.scrollTo({ top: 0 });
    } catch (err: unknown) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Could not submit your report right now. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (done)
    return (
      <div className="page site-container">
        <div className="form-panel text-center">
          <ShieldCheck className="size-14 text-success mx-auto mb-6" />
          <span className="tag mb-4">{t("demo")}</span>
          <h2>{t("received")}</h2>
          {reference && (
            <p className="tag mt-4">
              Reference: {reference}
            </p>
          )}
          <p className="hint mt-4">
            Your confidential report has been securely recorded. No police or support organizations
            have been notified, and no referral was automatically created.
          </p>
          <Button asChild size="lg">
            <Link to="/support">
              {t("support")}
              <ArrowRight />
            </Link>
          </Button>
        </div>
      </div>
    );

  return (
    <div className="page site-container">
      <PageIntro title="reportTitle" description="reportDesc" />
      <Notice />
      <div className="progress-steps" aria-label="Report progress">
        {steps.map((key, i) => (
          <div
            className={`progress-step ${i <= step ? "active" : ""}`}
            key={key}
            aria-current={i === step ? "step" : undefined}
          >
            <span className="block mb-1">0{i + 1}</span>
            {t(key)}
          </div>
        ))}
      </div>
      <form
        className="form-panel"
        onSubmit={(e) => {
          e.preventDefault();
          if (step === 4) void submit();
          else next();
        }}
      >
        <span className="eyebrow mb-3">
          <LockKeyhole className="size-3.5" />
          {t("noAccount")}
        </span>
        <h2>{t(stepKey)}</h2>
        <p className="hint">{t("optionalHint")}</p>
        {step === 0 && (
          <div className="choice-grid">
            {incidentKeys.map((key) => (
              <Button
                type="button"
                key={key}
                variant={draft.category === key ? "secondary" : "outline"}
                className="choice"
                aria-pressed={draft.category === key}
                onClick={() => setDraft((d) => ({ ...d, category: d.category === key ? "" : key }))}
              >
                <ShieldCheck />
                {t(key)}
                {draft.category === key && <Check className="ml-auto" />}
              </Button>
            ))}
          </div>
        )}
        {step === 1 && (
          <>
            <label className="form-field">
              {t("describe")}
              <textarea
                className="field-control"
                rows={4}
                maxLength={2000}
                value={draft.description}
                onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
              />
            </label>
            <label className="form-field">
              {t("when")}
              <input
                className="field-control"
                type="date"
                value={draft.when}
                onChange={(e) => setDraft((d) => ({ ...d, when: e.target.value }))}
              />
            </label>
            <label className="form-field">
              {t("where")}
              <input
                className="field-control"
                maxLength={200}
                value={draft.where}
                onChange={(e) => setDraft((d) => ({ ...d, where: e.target.value }))}
              />
            </label>
            <label className="form-field">
              {t("immediate")}
              <select
                className="field-control"
                value={draft.danger}
                onChange={(e) => setDraft((d) => ({ ...d, danger: e.target.value }))}
              >
                <option value="">{t("skip")}</option>
                <option value="yes">{t("yes")}</option>
                <option value="no">{t("no")}</option>
              </select>
            </label>
            {draft.danger === "yes" && <Notice>{t("danger")}</Notice>}
          </>
        )}
        {step === 2 && (
          <div className="choice-grid">
            {needsKeys.map((key) => (
              <Button
                key={key}
                type="button"
                className="choice"
                variant={draft.needs.includes(key) ? "secondary" : "outline"}
                aria-pressed={draft.needs.includes(key)}
                onClick={() =>
                  setDraft((d) => ({
                    ...d,
                    needs: d.needs.includes(key)
                      ? d.needs.filter((n) => n !== key)
                      : [...d.needs, key],
                  }))
                }
              >
                <HeartIcon />
                {t(key)}
                {draft.needs.includes(key) && <Check className="ml-auto" />}
              </Button>
            ))}
          </div>
        )}
        {step === 3 && (
          <>
            <div className="choice-grid">
              <Button
                className="choice"
                type="button"
                variant={draft.anonymous ? "secondary" : "outline"}
                aria-pressed={draft.anonymous}
                onClick={() =>
                  setDraft((d) => ({ ...d, anonymous: true, contact: "", contactAllowed: false }))
                }
              >
                <LockKeyhole />
                {t("anonymous")}
              </Button>
              <Button
                className="choice"
                type="button"
                variant={!draft.anonymous ? "secondary" : "outline"}
                aria-pressed={!draft.anonymous}
                onClick={() => setDraft((d) => ({ ...d, anonymous: false }))}
              >
                {t("provideContact")}
              </Button>
            </div>
            {!draft.anonymous && (
              <>
                <label className="form-field">
                  {t("contactInfo")}
                  <input
                    className="field-control"
                    maxLength={120}
                    value={draft.contact}
                    onChange={(e) => setDraft((d) => ({ ...d, contact: e.target.value }))}
                  />
                </label>
                <label className="consent">
                  <input
                    type="checkbox"
                    checked={draft.contactAllowed}
                    onChange={(e) => setDraft((d) => ({ ...d, contactAllowed: e.target.checked }))}
                  />
                  {t("allowContact")}
                </label>
              </>
            )}
            <div className="mt-6">
              <Notice>{t("reportConsent")}</Notice>
            </div>
          </>
        )}
        {step === 4 && (
          <>
            <div className="mb-6">
              {(
                [
                  {
                    label: "category",
                    value: draft.category ? t(draft.category as CopyKey) : t("notShared"),
                  },
                  { label: "describe", value: draft.description || t("notShared") },
                  { label: "when", value: draft.when || t("notShared") },
                  { label: "where", value: draft.where || t("notShared") },
                  {
                    label: "immediate",
                    value: draft.danger ? t(draft.danger as "yes" | "no") : t("notShared"),
                  },
                  {
                    label: "needs",
                    value: draft.needs.map((k) => t(k as CopyKey)).join(", ") || t("notShared"),
                  },
                  {
                    label: "preferences",
                    value: draft.anonymous ? t("anonymous") : draft.contact || t("notShared"),
                  },
                  { label: "allowContact", value: t(draft.contactAllowed ? "yes" : "no") },
                ] as const
              ).map(({ label, value }) => (
                <div key={label} className="review-row">
                  <span className="text-muted-foreground">{t(label)}</span>
                  <span>{value}</span>
                </div>
              ))}
            </div>
            {error && (
              <p role="alert" className="text-sm text-destructive mb-4">
                {error}
              </p>
            )}
            <label className="consent">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
              />
              {t("reportConsent")}
            </label>
          </>
        )}
        <div className="form-actions">
          <Button
            type="button"
            variant="ghost"
            disabled={step === 0 || submitting}
            onClick={() => setStep((v) => v - 1)}
          >
            <ArrowLeft />
            {t("back")}
          </Button>
          <Button type="submit" disabled={(step === 4 && !consent) || submitting}>
            {submitting ? "Submitting…" : t(step === 4 ? "submit" : "next")}
            <ArrowRight />
          </Button>
        </div>
      </form>
      <p className="text-xs text-muted-foreground text-center max-w-2xl mx-auto mt-6 leading-7">
        {t("privacyReminder")}
      </p>
    </div>
  );
}

function HeartIcon() {
  return <ShieldCheck />;
}
