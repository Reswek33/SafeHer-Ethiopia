import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  ShieldCheck,
  LockKeyhole,
  Heart,
  Globe2,
  Check,
  HandHeart,
  MessageCircle,
  CircleAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSafeHer } from "./context";
import { Notice, PageIntro, SupportCards } from "./shared";
import type { CopyKey } from "./i18n";
// Put your own photo at public/hero.png (or hero.jpg). If it is missing or fails to load,
// the built-in illustration is shown instead so the page never has a broken image.
function HeroImage() {
  const [src, setSrc] = useState("/hero.png");
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const img = ref.current;
    if (img && img.complete && img.naturalWidth === 0) setSrc("/hero-placeholder.svg");
  }, []);
  return (
    <img
      ref={ref}
      className="hero-image"
      src={src}
      alt="A woman, representing safety and support"
      width={736}
      height={915}
      onError={() => setSrc("/hero-placeholder.svg")}
    />
  );
}
export function HomePage() {
  const { t } = useSafeHer();
  return (
    <>
      <section className="hero hero-modern">
        <div className="hero-glow" aria-hidden="true" />
        <div className="site-container hero-content">
          <div className="hero-copy">
            <div className="eyebrow">
              <Heart className="size-3" />
              {t("safeSpace")}
            </div>
            <h1>
              {t("hero1")}
              <br />
              <span>{t("hero2")}</span>
            </h1>
            <p className="hero-description">{t("heroDesc")}</p>
            <div className="hero-actions">
              <Button asChild size="lg">
                <Link to="/help">
                  <Heart className="size-4" />
                  {t("helpNow")}
                  <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link to="/about">
                  {t("how")}
                  <ArrowRight />
                </Link>
              </Button>
            </div>
            <div className="hero-trust">
              <span>
                <LockKeyhole />
                {t("confidential")}
              </span>
              <span>
                <Check />
                {t("noAccount")}
              </span>
              <span>
                <Heart />
                {t("yourPace")}
              </span>
            </div>
          </div>
          <div className="hero-visual">
            <HeroImage />
            <Link to="/emergency" className="hero-sos-card" aria-label="SOS / Emergency Help: open the emergency section">
              <span className="hero-sos-icon">
                <CircleAlert />
              </span>
              <span>
                <strong>Need urgent help?</strong>
                <small>Open emergency support. No account needed.</small>
              </span>
              <ArrowRight className="hero-sos-arrow" />
            </Link>
          </div>
        </div>
      </section>
      <section className="home-emergency" aria-labelledby="home-emergency-title">
        <div className="site-container home-emergency-inner">
          <div>
            <h2 id="home-emergency-title">Are you in immediate danger?</h2>
            <p>
              Your safety comes first. Find urgent guidance and emergency support. You choose what to share, and
              location is never required.
            </p>
            <p className="home-emergency-demo">Demonstration only: no emergency responders are connected or notified.</p>
          </div>
          <Button asChild size="lg" className="emergency-button">
            <Link to="/emergency">
              <CircleAlert />
              SOS / Emergency Help
            </Link>
          </Button>
        </div>
      </section>
      <div className="trust-strip">
        <div className="site-container">
          <div className="trust-item">
            <ShieldCheck />
            {t("yourChoice")}
          </div>
          <div className="trust-item">
            <LockKeyhole />
            {t("confidential")}
          </div>
          <div className="trust-item">
            <Globe2 />
            {t("multilingual")}
          </div>
          <div className="trust-item">
            <HandHeart />
            {t("dignity")}
          </div>
        </div>
      </div>
      <section className="section site-container">
        <div className="section-heading">
          <span className="eyebrow">{t("supportEyebrow")}</span>
          <h2 className="section-title">{t("supportHeading")}</h2>
          <p className="section-subtitle">{t("supportDesc")}</p>
        </div>
        <SupportCards />
      </section>
      <section className="section soft-section">
        <div className="site-container">
          <div className="section-heading">
            <span className="eyebrow">{t("how")}</span>
            <h2 className="section-title">{t("howTitle")}</h2>
          </div>
          <div className="steps-grid steps-modern">
            {(["step1", "step2", "step3"] as const).map((key, i) => (
              <div key={key} className="step-card">
                <span className="step-number">0{i + 1}</span>
                <h3>{t(key)}</h3>
                <p>{t(`${key}Desc` as CopyKey)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className="section site-container">
        <div className="support-band support-band-modern">
          <div>
            <span className="eyebrow">{t("aiTitle")}</span>
            <h2 className="section-title">{t("talkTitle")}</h2>
            <p className="section-subtitle">
              {t("talkDesc")} · {t("demo")}
            </p>
          </div>
          <Button asChild size="lg">
            <Link to="/assistant">
              <MessageCircle />
              {t("talk")}
              <ArrowRight />
            </Link>
          </Button>
        </div>
      </section>
    </>
  );
}
export function HelpPage() {
  const { t } = useSafeHer();
  return (
    <div className="page site-container">
      <PageIntro title="help" description="supportDesc" />
      <Notice>
        <strong>{t("emergency")}</strong>
        <br />
        {t("danger")}
      </Notice>
      <SupportCards />
      <div className="support-band mt-10 border-t border-border pt-8">
        <div>
          <h2 className="section-title">{t("talkTitle")}</h2>
          <p className="section-subtitle">{t("reportDesc")}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button asChild>
            <Link to="/report">
              {t("report")}
              <ArrowRight />
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/assistant">{t("talk")}</Link>
          </Button>
        </div>
      </div>
      <div className="mt-8">
        <Notice />
      </div>
    </div>
  );
}
const resourceCopy: Record<string, [string, string, string]> = {
  physical: [
    "Physical violence includes hitting, pushing, restraining, or other actions that cause physical harm. Your safety matters. A qualified healthcare provider can help you explore care options.",
    "አካላዊ ጥቃት መምታት፣ መግፋት ወይም አካላዊ ጉዳት የሚያደርስ ድርጊት ነው። ደህንነትዎ አስፈላጊ ነው።",
    "Miidhaan qaamaa rukutuu, dhiibuu ykn gocha qaama miidhu of keessaa qaba. Nageenyi kee barbaachisaa dha.",
  ],
  sexual: [
    "Sexual violence is any sexual act without freely given consent. Consent must be voluntary and can be withdrawn. It is never your fault. Seek qualified medical or emotional support if and when you choose.",
    "ወሲባዊ ጥቃት ያለ ነጻ ፈቃድ የሚደረግ ወሲባዊ ድርጊት ነው። ጥፋቱ የእርስዎ አይደለም።",
    "Miidhaan saalaa gocha saalaa hayyama bilisaa malee raawwatamu dha. Yakka kee miti.",
  ],
  emotional: [
    "Threats, humiliation, intimidation, isolation, and controlling behaviour can be emotional abuse. You deserve respect. A trusted person or qualified counsellor may help you understand your options.",
    "ማስፈራራት፣ ማዋረድ፣ ማግለል እና መቆጣጠር ስሜታዊ ጥቃት ሊሆኑ ይችላሉ። ክብር ይገባዎታል።",
    "Sodaachisuu, salphisuu, kophaatti baasuu fi toʼachuun miidhaa miiraa taʼuu dandaʼu. Kabajni siif mala.",
  ],
  economic: [
    "Controlling access to money, preventing someone from working, or withholding essential resources can be economic abuse. A qualified support service may help you explore your choices safely.",
    "ገንዘብን መቆጣጠር፣ ሥራ ከመሥራት መከልከል ወይም አስፈላጊ ሀብትን መከልከል ኢኮኖሚያዊ ጥቃት ነው።",
    "Maallaqa toʼachuu, hojii dhowwuu ykn qabeenya barbaachisaa dhorkuun miidhaa dinagdee taʼuu dandaʼa.",
  ],
  harmful: [
    "Harmful practices include forced or child marriage and female genital mutilation. They violate dignity and bodily autonomy. Independently verified health and protection services can explain support options.",
    "ጎጂ ልማዶች የግዳጅ ወይም የሕፃናት ጋብቻ እና የሴት ብልት መግረዝን ያካትታሉ። ክብርን እና የአካል መብትን ይጥሳሉ።",
    "Gochaaleen miidhaa geessisan gaaʼela dirqamaa, gaaʼela daaʼimmanii fi kittannaa dubartootaa of keessaa qabu.",
  ],
  digital: [
    "Online harassment, stalking, threats, and sharing intimate images without consent are forms of digital violence. If safe, use a device you trust and review account access. Sudden changes may alert someone monitoring you; consider your own safety first.",
    "የመስመር ላይ ትንኮሳ፣ ክትትል እና ያለ ፈቃድ የግል ፎቶ መጋራት ዲጂታል ጥቃት ናቸው። ደህንነትዎን በቅድሚያ ያስቡ።",
    "Miidhaan dijitaalaa doorsisa, hordoffii fi suuraa dhuunfaa hayyama malee qooduu dabalata. Nageenya kee dursi.",
  ],
  trafficking: [
    "Trafficking involves exploitation through coercion, deception, or abuse of vulnerability. A qualified protection service can help assess safe options. Avoid confrontation if it would put you at greater risk.",
    "ሕገወጥ የሰዎች ዝውውር በማስገደድ ወይም በማታለል ብዝበዛ ማድረግ ነው። አደጋን የሚጨምር ግጭት ያስወግዱ።",
    "Daldalli namootaa dirqisiisuu ykn gowwoomsuun namoota saamuu dha. Tajaajila eegumsaa mirkanaaʼe barbaadi.",
  ],
  femicide: [
    "Femicide is the killing of a woman or girl because of her gender. Threats of lethal harm should be taken seriously. If there is immediate danger, prioritize moving to safety if possible and contacting verified local emergency services.",
    "ፌሚሳይድ በጾታዋ ምክንያት ሴት ወይም ልጃገረድን መግደል ነው። አፋጣኝ አደጋ ካለ ደህንነትን ያስቀድሙ።",
    "Femicide jechuun dubartii ykn intala sababa koorniyaa isheetiin ajjeesuu dha. Balaa hatattamaa yoo jiraate nageenya dursi.",
  ],
  rights: [
    "You deserve dignity, non-discrimination, and the freedom to make decisions about support. This is general information, not legal advice. Consult an independently verified, qualified legal service about your circumstances.",
    "ክብር፣ እኩልነት እና ስለ ድጋፍ የመወሰን ነጻነት ይገባዎታል። ይህ የሕግ ምክር አይደለም።",
    "Kabaja, walqixxummaa fi filannoo deeggarsaa gochuuf bilisummaa qabda. Kun gorsa seeraa miti.",
  ],
  assistance: [
    "You can seek information without making a report. Choose medical, emotional, legal, or protection support at your own pace. Verify a provider independently before sharing personal information.",
    "ሪፖርት ሳያደርጉ መረጃ ማግኘት ይችላሉ። የግል መረጃ ከመጋራትዎ በፊት አቅራቢውን ያረጋግጡ።",
    "Gabaasa osoo hin kennin odeeffannoo argachuu dandeessa. Odeeffannoo dhuunfaa qooduu dura kennataa mirkaneessi.",
  ],
};
export function ResourcesPage() {
  const { t, language } = useSafeHer();
  const index = language === "am" ? 1 : language === "om" ? 2 : 0;
  const titles: Record<string, string> = {
    trafficking:
      language === "am" ? "ሕገወጥ የሰዎች ዝውውር" : language === "om" ? "Daldala namootaa" : "Trafficking",
    femicide:
      language === "am" ? "ፌሚሳይድ" : language === "om" ? "Ajjeechaa dubartootaa" : "Femicide",
    rights:
      language === "am"
        ? "መብቶችዎን መረዳት"
        : language === "om"
          ? "Mirga kee hubachuu"
          : "Understanding your rights",
    assistance: t("help"),
  };
  return (
    <div className="page site-container">
      <PageIntro title="resources" description="talkDesc" />
      <Notice>
        <strong>{t("yourChoice")}</strong>
        <br />
        {t("danger")}
      </Notice>
      <div className="resource-grid">
        {Object.entries(resourceCopy).map(([key, text]) => (
          <details className="resource-item" key={key}>
            <summary>{titles[key] ?? t(key as CopyKey)}</summary>
            <p>{text[index]}</p>
          </details>
        ))}
      </div>
      <div className="mt-8">
        <Notice>{t("privacyReminder")}</Notice>
      </div>
      <Button asChild>
        <Link to="/support">
          {t("support")}
          <ArrowRight />
        </Link>
      </Button>
    </div>
  );
}
export function AboutPage() {
  const { t } = useSafeHer();
  return (
    <div className="page site-container">
      <PageIntro title="about" description="tagline" />
      <div className="max-w-3xl">
        <h2 className="section-title">SafeHer Ethiopia</h2>
        <p className="section-subtitle">{t("heroDesc")}</p>
        <p className="section-subtitle mt-4">
          Biruh-Enat Women’s Tech Innovation Hackathon 2026 · Track 01: Reporting GBV & Accessing
          Support.
        </p>
        <div className="steps-grid my-10">
          {(["step1", "step2", "step3"] as const).map((key, i) => (
            <div key={key}>
              <div className="step-number">0{i + 1}</div>
              <h3>{t(key)}</h3>
              <p>{t(`${key}Desc` as CopyKey)}</p>
            </div>
          ))}
        </div>
        <h2 className="section-title">{t("yourChoice")}</h2>
        <div className="flex flex-wrap gap-3 my-6">
          {(["confidential", "multilingual", "dignity", "yourPace"] as const).map((key) => (
            <span className="tag" key={key}>
              <ShieldCheck className="size-3" />
              {t(key)}
            </span>
          ))}
        </div>
        <Notice />
        <p className="section-subtitle">{t("privacyReminder")}</p>
        <Button asChild className="mt-7">
          <Link to="/help">
            {t("helpNow")}
            <ArrowRight />
          </Link>
        </Button>
      </div>
    </div>
  );
}
export function PrivacyPage() {
  const { t } = useSafeHer();
  return (
    <div className="page site-container">
      <PageIntro title="privacy" description="yourChoice" />
      <div className="max-w-3xl">
        <Notice>{t("privacyReminder")}</Notice>
        <h2 className="section-title">{t("confidential")}</h2>
        <p className="section-subtitle">{t("reportConsent")}</p>
        <p className="section-subtitle mt-5">{t("referralConsent")}</p>
        <h2 className="section-title mt-8">{t("demo")}</h2>
        <Notice />
        <p className="section-subtitle">
          Sensitive form and chat input stays only in this page’s current memory. Reloading, leaving
          the form, clearing the conversation, or Quick Exit removes it. This does not prevent
          someone from viewing your screen, monitoring your device, or seeing your browser history.
        </p>
        <Button asChild className="mt-7">
          <Link to="/resources">
            {t("resources")}
            <ArrowRight />
          </Link>
        </Button>
      </div>
    </div>
  );
}
export function ContactPage() {
  const { t } = useSafeHer();
  return (
    <div className="page site-container">
      <PageIntro title="contact" description="tagline" />
      <div className="max-w-2xl">
        <Notice />
        <p className="section-subtitle">
          SafeHer Ethiopia is a hackathon demonstration. There is no monitored contact inbox or
          support phone line. Please do not send personal information. For support, use
          independently verified local services or someone you trust.
        </p>
        <div className="mt-7">
          <Notice>{t("danger")}</Notice>
          <Button asChild>
            <Link to="/help">
              {t("help")}
              <ArrowRight />
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
