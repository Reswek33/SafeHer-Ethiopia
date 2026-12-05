import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Search, MapPin, Clock, ArrowRight, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  ApiError,
  createReferralApi,
  fetchPublicServicesApi,
  fetchServiceLocationsApi,
  type ApiPublicService,
} from "./api-client";
import { useSafeHer } from "./context";
import { categories, Modal, Notice, PageIntro } from "./shared";
import type { Category, Provider } from "./demo-service";

interface DirectoryProvider extends Provider {
  serviceItems: { id: string; name: string; available: boolean }[];
}

function groupServicesIntoProviders(items: ApiPublicService[]): DirectoryProvider[] {
  const grouped = new Map<string, DirectoryProvider>();
  for (const item of items) {
    const existing = grouped.get(item.organizationId);
    if (!existing) {
      grouped.set(item.organizationId, {
        id: item.organizationId,
        name: item.organizationName,
        category: item.categoryKey as Category,
        location: item.location,
        description: item.description,
        hours: item.openingHours,
        services: [item.name],
        serviceItems: [{ id: item.id, name: item.name, available: item.available }],
        available: item.available && item.acceptingReferrals,
        demoVerified: item.verified,
        contact: item.contactInfo,
      });
    } else {
      existing.services.push(item.name);
      existing.serviceItems.push({ id: item.id, name: item.name, available: item.available });
      if (item.available && item.acceptingReferrals) {
        existing.available = true;
      }
    }
  }
  return Array.from(grouped.values());
}

export function SupportPage({ initialCategory = "" }: { initialCategory?: string }) {
  const { t, language, setReferrals } = useSafeHer();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(initialCategory);
  const [location, setLocation] = useState("");
  const [providers, setProviders] = useState<DirectoryProvider[]>([]);
  const [locations, setLocations] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [selected, setSelected] = useState<DirectoryProvider | null>(null);
  const [mode, setMode] = useState<"details" | "referral" | "done">("details");
  const [selectedServiceId, setSelectedServiceId] = useState("");
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [reference, setReference] = useState("");

  useEffect(() => {
    let active = true;
    fetchServiceLocationsApi()
      .then((res) => {
        if (active) setLocations(res.locations);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError("");
    const timer = setTimeout(() => {
      fetchPublicServicesApi({ q: query, category, location })
        .then((res) => {
          if (!active) return;
          setProviders(groupServicesIntoProviders(res.services));
        })
        .catch((err: unknown) => {
          if (!active) return;
          setLoadError(
            err instanceof ApiError
              ? err.message
              : "Could not load support services from the server.",
          );
          setProviders([]);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 150);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, category, location]);

  function open(provider: DirectoryProvider, newMode: "details" | "referral") {
    setSelected(provider);
    setMode(newMode);
    const firstAvailable =
      provider.serviceItems.find((s) => s.available) ?? provider.serviceItems[0];
    setSelectedServiceId(firstAvailable?.id ?? "");
    setConsent(false);
    setSubmitError("");
  }

  async function submit() {
    if (!selected || !consent || !selectedServiceId || submitting) return;
    setSubmitting(true);
    setSubmitError("");
    try {
      const created = await createReferralApi({
        organizationId: selected.id,
        serviceId: selectedServiceId,
        consent: true,
        language,
      });
      setReferrals((rows) => [
        {
          id: created.reference,
          providerId: created.organizationId,
          service: created.service,
          status: created.status,
          date: created.date,
        },
        ...rows,
      ]);
      setReference(created.reference);
      setMode("done");
      setConsent(false);
    } catch (err: unknown) {
      setSubmitError(
        err instanceof ApiError ? err.message : "Could not submit referral. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  const selectedServiceItem = selected?.serviceItems.find((s) => s.id === selectedServiceId);

  return (
    <div className="page site-container">
      <PageIntro title="support" description="supportDesc" />
      <Notice />
      <div className="filter-bar">
        <label className="search-field">
          <Search />
          <span className="sr-only">{t("search")}</span>
          <input
            className="field-control"
            placeholder={t("search")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <select
          aria-label={t("category")}
          className="field-control w-auto"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option value="">{t("all")}</option>
          {categories.map((c) => (
            <option key={c.key} value={c.key}>
              {t(c.key)}
            </option>
          ))}
        </select>
        <select
          aria-label={t("where")}
          className="field-control w-auto"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
        >
          <option value="">{t("allLocations")}</option>
          {locations.map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </select>
      </div>
      <p className="text-xs text-muted-foreground mb-5">
        {loading ? "Loading services…" : `${providers.length} ${t("services")} · ${t("demo")}`}
      </p>
      {loadError && <Notice>{loadError}</Notice>}
      <div className="directory-grid">
        {providers.map((p) => (
          <article className="provider-card" key={p.id}>
            <span className="tag">
              {t(p.category)} · {p.demoVerified ? "Verified" : t("demo")}
            </span>
            <h2>{p.name}</h2>
            <p>{p.description}</p>
            <div className="provider-meta">
              <MapPin />
              {p.location}
            </div>
            <div className="provider-meta">
              <Clock />
              {p.hours}
            </div>
            <div className="provider-meta">
              <span className={p.available ? "text-success" : "text-warning"}>
                {p.available ? "● Sample availability" : "● Sample unavailable"}
              </span>
            </div>
            <div className="flex flex-wrap gap-2 mt-6">
              <Button variant="outline" size="sm" onClick={() => open(p, "details")}>
                {t("details")}
              </Button>
              <Button size="sm" disabled={!p.available} onClick={() => open(p, "referral")}>
                {t("referral")}
                <ArrowRight />
              </Button>
            </div>
          </article>
        ))}
      </div>
      {!loading && providers.length === 0 && !loadError && (
        <div className="empty-state">
          <Search className="size-8 mx-auto mb-4" />
          <p>{t("noResults")}</p>
          <Button
            variant="link"
            onClick={() => {
              setQuery("");
              setCategory("");
              setLocation("");
            }}
          >
            {t("reset")}
          </Button>
        </div>
      )}
      {selected && (
        <Modal
          title={
            mode === "done"
              ? t("referralDone")
              : mode === "referral"
                ? t("referralTitle")
                : selected.name
          }
          onClose={() => setSelected(null)}
        >
          {mode === "done" ? (
            <>
              <CheckCircle2 className="size-12 text-success mb-5" />
              <p className="section-subtitle">{t("referralDoneDesc")}</p>
              <p className="tag mt-5">
                {reference} · {t("pending")}
              </p>
              <div className="flex flex-wrap gap-3 mt-6">
                <Button asChild>
                  <Link to="/organization/login">
                    {t("organization")}
                    <ArrowRight />
                  </Link>
                </Button>
                <Button variant="outline" onClick={() => setSelected(null)}>
                  {t("close")}
                </Button>
              </div>
            </>
          ) : (
            <>
              <span className="tag mb-4">
                {t(selected.category)} · {selected.demoVerified ? "Verified" : t("demo")}
              </span>
              <p className="section-subtitle">{selected.description}</p>
              <div className="provider-meta">
                <MapPin />
                {selected.location}
              </div>
              <div className="provider-meta">
                <Clock />
                {selected.hours}
              </div>
              <p className="section-subtitle mt-4">{selected.contact}</p>
              <h3 className="text-sm font-semibold mt-6 mb-3">{t("services")}</h3>
              <ul className="text-sm text-muted-foreground space-y-2 mb-6">
                {selected.serviceItems.map((s) => (
                  <li key={s.id}>
                    • {s.name} {!s.available ? "(unavailable)" : ""}
                  </li>
                ))}
              </ul>
              {mode === "details" ? (
                <>
                  <Notice>
                    No real referral requirements are available for this fictional provider. In this
                    demo, select a service and give informed consent. No account or incident
                    disclosure is needed.
                  </Notice>
                  <Button disabled={!selected.available} onClick={() => setMode("referral")}>
                    {t("referral")}
                    <ArrowRight />
                  </Button>
                </>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void submit();
                  }}
                >
                  <label className="form-field">
                    {t("needs")}
                    <select
                      className="field-control"
                      value={selectedServiceId}
                      onChange={(e) => setSelectedServiceId(e.target.value)}
                    >
                      {selected.serviceItems
                        .filter((s) => s.available)
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  <Notice>
                    <strong>{selected.name}</strong>
                    <br />
                    {selectedServiceItem?.name ?? ""}
                    <br />
                    Only a random referral reference, organization, chosen service and status will be
                    shared. No personal contact or confidential report is attached.
                  </Notice>
                  {submitError && (
                    <p role="alert" className="text-sm text-destructive mt-4">
                      {submitError}
                    </p>
                  )}
                  <label className="consent">
                    <input
                      type="checkbox"
                      checked={consent}
                      onChange={(e) => setConsent(e.target.checked)}
                    />
                    {t("referralConsent")}
                  </label>
                  <Button
                    type="submit"
                    className="mt-6"
                    disabled={!consent || !selectedServiceId || submitting}
                  >
                    {submitting ? "Submitting…" : t("referralSubmit")}
                    <ArrowRight />
                  </Button>
                </form>
              )}
            </>
          )}
        </Modal>
      )}
    </div>
  );
}
