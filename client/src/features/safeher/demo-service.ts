import { translate, type Language } from "./i18n";
export type Category = "medical" | "legal" | "psychological" | "protection";
export type Status = "pending" | "accepted" | "completed" | "declined";
export interface Provider {
  id: string;
  name: string;
  category: Category;
  location: string;
  description: string;
  hours: string;
  services: string[];
  available: boolean;
  demoVerified: boolean;
  contact: string;
}
export interface Referral {
  id: string;
  providerId: string;
  service: string;
  status: Status;
  date: string;
}
export const providers: Provider[] = [
  {
    id: "p1",
    name: "Selam Care Centre",
    category: "medical",
    location: "Addis Ababa (sample district)",
    description:
      "A fictional one-stop centre offering compassionate medical consultations and wellbeing support.",
    hours: "Mon–Fri, 9:00–17:00 (sample)",
    services: ["Medical consultation", "Wellbeing assessment"],
    available: true,
    demoVerified: false,
    contact: "Not available — fictional provider",
  },
  {
    id: "p2",
    name: "New Path Legal Support",
    category: "legal",
    location: "Addis Ababa (sample district)",
    description:
      "A fictional legal aid service helping women explore their rights and available options.",
    hours: "Mon–Fri, 9:00–16:00 (sample)",
    services: ["Legal information", "Rights consultation"],
    available: true,
    demoVerified: false,
    contact: "Not available — fictional provider",
  },
  {
    id: "p3",
    name: "Hope & Healing Collective",
    category: "psychological",
    location: "Adama (sample district)",
    description:
      "A fictional counselling service with individual emotional support and listening sessions.",
    hours: "Mon–Sat, 10:00–17:00 (sample)",
    services: ["Counselling session", "Emotional support"],
    available: true,
    demoVerified: false,
    contact: "Not available — fictional provider",
  },
  {
    id: "p4",
    name: "Safe Haven Women’s Centre",
    category: "protection",
    location: "Bahir Dar (sample district)",
    description:
      "A fictional protection service demonstrating safe accommodation and safety planning options.",
    hours: "By appointment (sample)",
    services: ["Shelter consultation", "Safety planning"],
    available: true,
    demoVerified: false,
    contact: "Not available — fictional provider",
  },
  {
    id: "p5",
    name: "Biruh Wellness Clinic",
    category: "medical",
    location: "Adama (sample district)",
    description: "A fictional women-focused clinic demonstrating access to supportive healthcare.",
    hours: "Mon–Fri, 8:30–16:30 (sample)",
    services: ["Healthcare appointment", "Medical consultation"],
    available: true,
    demoVerified: false,
    contact: "Not available — fictional provider",
  },
  {
    id: "p6",
    name: "Together Counselling Space",
    category: "psychological",
    location: "Addis Ababa (sample district)",
    description: "A fictional, non-judgmental space for counselling and emotional wellbeing.",
    hours: "Tue–Sat, 9:00–17:00 (sample)",
    services: ["Counselling session", "Listening session"],
    available: false,
    demoVerified: false,
    contact: "Not available — fictional provider",
  },
];
export const seedReferrals: Referral[] = [
  {
    id: "DEMO-001",
    providerId: "p1",
    service: "Medical consultation",
    status: "pending",
    date: "2026-12-01",
  },
  {
    id: "DEMO-002",
    providerId: "p1",
    service: "Wellbeing assessment",
    status: "accepted",
    date: "2026-11-30",
  },
  {
    id: "DEMO-003",
    providerId: "p1",
    service: "Medical consultation",
    status: "completed",
    date: "2026-11-28",
  },
  {
    id: "DEMO-004",
    providerId: "p2",
    service: "Rights consultation",
    status: "pending",
    date: "2026-12-01",
  },
];
export interface ReportDraft {
  category: string;
  description: string;
  when: string;
  where: string;
  danger: string;
  needs: string[];
  anonymous: boolean;
  contact: string;
  contactAllowed: boolean;
}
export function emptyReport(): ReportDraft {
  return {
    category: "",
    description: "",
    when: "",
    where: "",
    danger: "",
    needs: [],
    anonymous: true,
    contact: "",
    contactAllowed: false,
  };
}
export function maySubmit(consent: boolean): boolean {
  return consent;
}
export function makeReferral(provider: Provider, service: string, consent: boolean): Referral {
  if (!consent) throw new Error("Informed consent is required.");
  if (!provider.available || !provider.services.includes(service))
    throw new Error("Select an available service.");
  return {
    id: `DEMO-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
    providerId: provider.id,
    service,
    status: "pending",
    date: new Date().toISOString().slice(0, 10),
  };
}
export function mockGuidance(message: string, language: Language): string {
  const text = message.toLowerCase();
  if (/danger|hurting|hurt me|kill|emergency|unsafe|አደጋ|እየጎዳ|balaa|miidhaa jira/.test(text))
    return translate("danger", language);
  if (/legal|law|rights|ሕግ|መብት|seeraa|mirga/.test(text)) return translate("aiLegal", language);
  if (/psycholog|counsel|emotional|sad|ሥነ|ስሜት|xiinsammuu|gorsa/.test(text))
    return translate("aiEmotional", language);
  if (/report|ማሳወቅ|ሪፖርት|gabaas/.test(text)) return translate("aiReport", language);
  if (/gender|what is|በጾታ|koorniyaa/.test(text)) return translate("aiGbv", language);
  return translate("aiGeneral", language);
}
// Future integration boundary: replace mock adapters with authenticated server-backed services.
// Never add keys, real provider contacts, or sensitive browser persistence to this module.
