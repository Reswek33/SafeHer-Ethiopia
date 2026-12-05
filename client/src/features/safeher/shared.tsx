import { Link, useLocation } from "@tanstack/react-router";
import {
  Heart,
  Shield,
  LogOut,
  LockKeyhole,
  Globe2,
  Menu,
  X,
  ArrowRight,
  MessageCircle,
  Info,
  HeartPulse,
  Scale,
  HandHeart,
  ShieldCheck,
  CircleAlert,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useSafeHer } from "./context";
import { languageNames, type CopyKey, type Language } from "./i18n";
export const categories = [
  { key: "medical", description: "medicalDesc", icon: HeartPulse },
  { key: "legal", description: "legalDesc", icon: Scale },
  { key: "psychological", description: "psychologicalDesc", icon: HandHeart },
  { key: "protection", description: "protectionDesc", icon: ShieldCheck },
] as const;
export function Brand() {
  return (
    <Link to="/" className="brand" aria-label="SafeHer Ethiopia home">
      <span className="brand-symbol">
        <Shield />
        <Heart />
      </span>
      <span className="brand-name">
        SafeHer<span className="brand-country">Ethiopia</span>
      </span>
    </Link>
  );
}
export function LanguageSelect() {
  const { language, setLanguage } = useSafeHer();
  return (
    <label className="language-wrap flex items-center gap-1.5">
      <Globe2 className="size-3.5 text-muted-foreground" />
      <span className="sr-only">Language</span>
      <select
        aria-label="Language"
        className="language-select"
        value={language}
        onChange={(e) => setLanguage(e.target.value as Language)}
      >
        {Object.entries(languageNames).map(([key, name]) => (
          <option key={key} value={key}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}
export function QuickExit() {
  const { t, clearSession } = useSafeHer();
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => {
        clearSession();
        window.location.replace("https://www.google.com/");
      }}
      title={t("privacyReminder")}
    >
      <LogOut className="size-3" />
      {t("exit")}
    </Button>
  );
}
const nav = [
  ["/", "home"],
  ["/help", "help"],
  ["/report", "report"],
  ["/support", "support"],
  ["/assistant", "assistant"],
  ["/about", "about"],
] as const;
export function SiteShell({ children }: { children: ReactNode }) {
  const { t, setEmergencyReceipt } = useSafeHer();
  const [open, setOpen] = useState(false);
  const location = useLocation();
  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    if (!location.pathname.startsWith("/emergency")) setEmergencyReceipt(null);
  }, [location.pathname, setEmergencyReceipt]);
  return (
    <>
      <a href="#main-content" className="sr-only focus:not-sr-only">
        Skip to content
      </a>
      <div className="site-navigation">
        <div className="safety-bar">
          <div className="site-container">
            <span className="flex items-center gap-2">
              <LockKeyhole className="size-3" />
              {t("safetyBar")}
            </span>
            <div className="flex items-center gap-5">
              <Link to="/privacy" className="privacy-mini">
                {t("privacy")}
              </Link>
              <QuickExit />
            </div>
          </div>
        </div>
        <header className="site-header">
          <div className="site-container nav-row">
            <Brand />
            <nav aria-label="Main navigation" className="desktop-nav">
              {nav.map(([path, key]) => (
                <Link key={path} to={path} activeOptions={{ exact: true }}>
                  {t(key)}
                </Link>
              ))}
            </nav>
            <LanguageSelect />
            <Button asChild className="emergency-nav emergency-button" size="sm">
              <Link to="/emergency">
                <CircleAlert />
                <span className="emergency-nav-full">SOS / Emergency Help</span>
                <span className="emergency-nav-short">SOS</span>
              </Link>
            </Button>
            <Button
              className="mobile-menu"
              variant="ghost"
              size="icon"
              aria-label={open ? "Close menu" : "Open menu"}
              aria-expanded={open}
              onClick={() => setOpen((v) => !v)}
            >
              {open ? <X /> : <Menu />}
            </Button>
          </div>
          {open && (
            <nav className="mobile-nav" aria-label="Mobile navigation">
              <Link to="/emergency">SOS / Emergency Help</Link>
              {nav.map(([path, key]) => (
                <Link key={path} to={path}>
                  {t(key)}
                </Link>
              ))}
              <Link to="/resources">{t("resources")}</Link>
            </nav>
          )}
        </header>
      </div>
      <main id="main-content">{children}</main>
      <footer className="site-footer">
        <div className="site-container">
          <div className="footer-top">
            <div>
              <Brand />
              <p className="mt-4 text-xs text-muted-foreground">{t("tagline")}</p>
            </div>
            <div className="footer-links">
              <Link to="/about">{t("about")}</Link>
              <Link to="/contact">{t("contact")}</Link>
              <Link to="/privacy">{t("privacy")}</Link>
              <Link to="/resources">{t("resources")}</Link>
              <Link to="/organization/login">{t("organization")}</Link>
            </div>
          </div>
          <div className="footer-note">
            <p>
              © 2026 SafeHer Ethiopia · Biruh-Enat Women’s Tech Innovation Hackathon
              <br />
              {t("demoNotice")}
              <br />
              <a
                href="https://www.pinterest.com/mexo_g/ethiopian-beauty/"
                target="_blank"
                rel="noreferrer noopener"
              >
                Home photo source: Pinterest
              </a>
            </p>
            <Link to="/privacy" className="max-w-sm">
              {t("privacyReminder")}
            </Link>
          </div>
        </div>
      </footer>
      {location.pathname !== "/assistant" && (
        <Button asChild className="floating-assistant" size="icon">
          <Link to="/assistant" aria-label={t("assistant")} title={t("assistant")}>
            <MessageCircle className="size-6" />
          </Link>
        </Button>
      )}
    </>
  );
}
export function PageIntro({
  title,
  description,
  eyebrow = "supportEyebrow",
}: {
  title: CopyKey;
  description?: CopyKey;
  eyebrow?: CopyKey;
}) {
  const { t } = useSafeHer();
  return (
    <div className="page-intro">
      <span className="eyebrow">{t(eyebrow)}</span>
      <h1>{t(title)}</h1>
      {description && <p>{t(description)}</p>}
    </div>
  );
}
export function Notice({ children }: { children?: ReactNode }) {
  const { t } = useSafeHer();
  return (
    <div className="notice">
      <Info />
      <div>{children ?? t("demoNotice")}</div>
    </div>
  );
}
export function SupportCards() {
  const { t } = useSafeHer();
  return (
    <div className="service-grid">
      {categories.map(({ key, description, icon: Icon }) => (
        <Link className="service-card" to="/support" search={{ category: key }} key={key}>
          <div className="service-icon">
            <Icon className="size-6" />
          </div>
          <h3>{t(key)}</h3>
          <p>{t(description)}</p>
          <span className="card-link">
            {t("explore")}
            <ArrowRight className="size-3.5" />
          </span>
        </Link>
      ))}
    </div>
  );
}
export function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const { t } = useSafeHer();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prior = document.activeElement;
    const el = ref.current;
    el?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab" && el) {
        const controls = Array.from(
          el.querySelectorAll<HTMLElement>("button,input,select,a[href],textarea"),
        ).filter((c) => !c.hasAttribute("disabled"));
        const first = controls[0];
        const last = controls.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (prior instanceof HTMLElement) prior.focus();
    };
  }, [onClose]);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal"
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <h2>{title}</h2>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label={t("close")}>
            <X />
          </Button>
        </div>
        {children}
      </div>
    </div>
  );
}
export function pageHead(title: string, description: string) {
  return {
    meta: [
      { title: `${title} | SafeHer Ethiopia` },
      { name: "description", content: description },
      { property: "og:title", content: `${title} | SafeHer Ethiopia` },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  };
}
