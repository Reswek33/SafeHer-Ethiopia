import { env } from "../../config/env.js";
import { logger } from "../../lib/logger.js";
import type { PublicServiceItem } from "../../store/types.js";

export type AiLanguage = "en" | "am" | "om";

export interface AiReply {
  reply: string;
  language: AiLanguage;
  mode: "live" | "fallback_demo";
  isFallback: boolean;
  immediateDangerDetected: boolean;
  disclaimer: string;
}

export interface AiClient {
  generate(prompt: {
    systemPrompt: string;
    message: string;
    history: { role: "user" | "assistant"; text: string }[];
  }): Promise<string | null>;
}

const DANGER_PATTERN =
  /danger|hurting|hurt me|kill|emergency|unsafe|hit me|beating|threat|weapon|bleeding|አደጋ|እየጎዳ|ይገድለኛል|balaa|miidhaa jira|na ajjeesa/i;

const IMMEDIATE_DANGER_TEXT: Record<AiLanguage, string> = {
  en: "If you are in immediate danger, move to a safer place or toward trusted people if you can. Contact a trusted person or local emergency services using a number you have independently verified. SafeHer Ethiopia cannot dispatch emergency responders from this chat. You can also review safety guidance on the Emergency page without creating an account.",
  am: "አፋጣኝ አደጋ ውስጥ ከሆኑ ከቻሉ ወደ ደህንነቱ የተጠበቀ ቦታ ወይም ወደሚያምኗቸው ሰዎች ይሂዱ። የሚያምኑትን ሰው ወይም በተረጋገጠ ቁጥር የአካባቢ አደጋ ጊዜ አገልግሎትን ያግኙ። ይህ ውይይት የአደጋ ጊዜ ቡድን መላክ አይችልም።",
  om: "Yoo balaa hatattamaa keessa jirtu taʼe, yoo dandeesse bakka nagaa ykn gara namoota amantuu deemi. Nama amantu ykn tajaajila balaa hatattamaa naannoo kee lakkoofsa mirkanaaʼeen qunnami. Mariin kun gargaarsa hatattamaa erguu hin dandaʼu.",
};

const DISCLAIMERS: Record<AiLanguage, string> = {
  en: "General information only — not legal, medical, psychological, or emergency advice. No conversation is saved.",
  am: "አጠቃላይ መረጃ ብቻ — የሕግ፣ የሕክምና፣ የሥነ ልቦና ወይም የአደጋ ጊዜ ምክር አይደለም። ውይይቱ አይቀመጥም።",
  om: "Odeeffannoo waliigalaa qofa — gorsa seeraa, yaalaa, xiinsammuu ykn balaa hatattamaa miti. Mariin kun hin kuufamu.",
};

export function detectImmediateDanger(text: string): boolean {
  return DANGER_PATTERN.test(text);
}

/** Strips potential phone numbers or email addresses before sending text to an external LLM. */
export function redactPotentialPii(text: string): string {
  return text
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[redacted-email]")
    .replace(/(?:\+?\d[\d\s().-]{6,}\d)/g, "[redacted-number]");
}

function buildKnowledgeContext(services: PublicServiceItem[]): string {
  const verified = services.filter((s) => !s.isFictionalDemo && s.verificationStatus === "VERIFIED");
  const demo = services.filter((s) => s.isFictionalDemo);

  const lines: string[] = [
    "Curated SafeHer Ethiopia Knowledge:",
    "- Categories of support: Healthcare (medical consultation, wellbeing assessment), Psychosocial Support (counselling, emotional listening), Legal and Justice (rights information, legal aid), Safety and Protection (safe shelter consultation, safety planning).",
    "- Confidential Reporting (/report): 5-step optional form, no account required, anonymous by default, never automatically shared with police or organizations.",
    "- Referrals (/support): survivor chooses a provider and service, reviews exact shared fields, and gives explicit consent. Incident reports are never automatically attached.",
    "- Emergency Guidance (/emergency): separate from confidential reporting; currently in demonstration mode unless a verified emergency partner is connected.",
  ];

  if (verified.length > 0) {
    lines.push("Verified support services currently in database (no invented contacts):");
    for (const svc of verified.slice(0, 12)) {
      lines.push(`- ${svc.organizationName} | ${svc.name} (${svc.category}) | ${svc.location}`);
    }
  } else {
    lines.push(
      `Note: All ${demo.length} listings currently in Find Support are fictional demonstration examples (not real providers). Never invent phone numbers or claim they are real providers.`,
    );
  }
  return lines.join("\n");
}

function buildSystemPrompt(language: AiLanguage, services: PublicServiceItem[]): string {
  const langName = language === "am" ? "Amharic" : language === "om" ? "Afaan Oromoo" : "English";
  return [
    "You are the SafeHer Ethiopia Support Assistant, supporting women in Ethiopia seeking information about gender-based violence (GBV) and support options.",
    `Respond in ${langName}.`,
    "Strict safety and ethics rules:",
    "1. Always be respectful, compassionate, and non-judgmental. Never blame or doubt survivors.",
    "2. Never pressure survivors to report to police or anyone else.",
    "3. Never pretend to be a lawyer, medical doctor, therapist, or emergency responder.",
    "4. Never invent organization names, addresses, or emergency phone numbers. Only mention verified services listed below if any exist, or explain how to browse Find Support.",
    "5. Never guarantee that assistance or shelter will be provided.",
    "6. Never ask for identifying personal information (names, phone numbers, exact addresses).",
    "7. If immediate danger is mentioned, prioritize short, calm safety guidance to move to safety and contact independently verified emergency help or a trusted person.",
    "",
    buildKnowledgeContext(services),
  ].join("\n");
}

export function buildFallbackResponse(
  message: string,
  language: AiLanguage,
  services: PublicServiceItem[],
): { reply: string; immediateDangerDetected: boolean } {
  const text = message.toLowerCase();
  const immediateDangerDetected = detectImmediateDanger(text);

  if (immediateDangerDetected) {
    return { reply: IMMEDIATE_DANGER_TEXT[language], immediateDangerDetected: true };
  }

  const verifiedCount = services.filter(
    (s) => !s.isFictionalDemo && s.verificationStatus === "VERIFIED",
  ).length;

  const demoClause: Record<AiLanguage, string> = {
    en:
      verifiedCount > 0
        ? `There are ${verifiedCount} verified support services listed in Find Support.`
        : "Note: This is a fallback demonstration response, and listings currently shown in Find Support are fictional examples.",
    am:
      verifiedCount > 0
        ? `በድጋፍ ማውጫው ውስጥ ${verifiedCount} የተረጋገጡ አገልግሎቶች አሉ።`
        : "ማሳሰቢያ፡ ይህ የማሳያ መለዋወጫ ምላሽ ሲሆን በድጋፍ ማውጫው ውስጥ ያሉት ምሳሌዎች የልብ ወለድ ናቸው።",
    om:
      verifiedCount > 0
        ? `Tarree Deeggarsaa keessatti tajaajiloonni mirkanaaʼan ${verifiedCount} jiru.`
        : "Hubachiisa: Kun deebii agarsiisaa yeroo API hin argamne kennamu yoo taʼu, fakkeenyonni tarree keessaa kan dhugaa miti.",
  };

  if (/legal|law|rights|ሕግ|መብት|seeraa|mirga/.test(text)) {
    const base: Record<AiLanguage, string> = {
      en: "You have the right to make your own choices at your own pace. A qualified, independently verified legal service can explain options for your situation without requiring you to file a police report first.",
      am: "በራስዎ ፍጥነት የራስዎን ምርጫ የመወሰን መብት አለዎት። የተረጋገጠ የሕግ አገልግሎት መጀመሪያ ለፖሊስ ሪፖርት ማድረግ ሳይጠበቅብዎ ምርጫዎችዎን ሊያብራራ ይችላል።",
      om: "Saffisa keetiin filannoo ofii kee gochuuf mirga qabda. Tajaajilli seeraa mirkanaaʼe dursa poolisiitti osoo hin gabaasin filannoo kee siif ibsuu dandaʼa.",
    };
    return { reply: `${base[language]} ${demoClause[language]}`, immediateDangerDetected: false };
  }

  if (/psycholog|counsel|emotional|sad|stress|trauma|ሥነ|ስሜት|xiinsammuu|gorsa/.test(text)) {
    const base: Record<AiLanguage, string> = {
      en: "What you are feeling matters, and it is never your fault. Psychosocial support offers confidential listening and counselling. You can browse Psychosocial Support in Find Support and request a referral only if and when you consent.",
      am: "ስሜትዎ አስፈላጊ ነው፣ ጥፋቱም የእርስዎ አይደለም። የሥነ ልቦና ድጋፍ ያለ ፍርድ ማዳመጥና የምክር አገልግሎት ይሰጣል። በፈቃድዎ ብቻ ሪፈራል መጠየቅ ይችላሉ።",
      om: "Miirri kee barbaachisaa dha, yakkiis kan kee miti. Deeggarsi xiinsammuu murtii malee dhaggeeffachuu fi gorsa kenna. Hayyama keetiin qofa ergaa deeggarsaa gaafachuu dandeessa.",
    };
    return { reply: `${base[language]} ${demoClause[language]}`, immediateDangerDetected: false };
  }

  if (/report|ማሳወቅ|ሪፖርት|gabaas/.test(text)) {
    const base: Record<AiLanguage, string> = {
      en: "Confidential reporting is completely optional and does not require an account or your name. Any report you submit is never automatically shared with police or organizations, and it does not automatically create a referral.",
      am: "ሚስጥራዊ ሪፖርት ማድረግ ሙሉ በሙሉ በፍላጎትዎ ነው፤ መለያ ወይም ስም አያስፈልግም። የሚያስገቡት ሪፖርት ለፖሊስ ወይም ለድርጅቶች በራስ-ሰር አይላክም።",
      om: "Gabaasni iccitii guutummaatti fedhii keetiin taʼa; herrega ykn maqaa hin barbaadu. Gabaasni galchitu ofumaan poolisiitti ykn dhaabbataatti hin ergamu.",
    };
    return { reply: `${base[language]} ${demoClause[language]}`, immediateDangerDetected: false };
  }

  if (/referral|refer|connect|ሪፈራል|ergaa/.test(text)) {
    const base: Record<AiLanguage, string> = {
      en: "Referrals let you connect with a chosen organization and service only after reviewing exactly what information is shared and giving explicit consent. Incident reports are never automatically attached.",
      am: "ሪፈራል የሚጋራውን መረጃ አይተው ግልጽ ፈቃድ ከሰጡ በኋላ ብቻ ከመረጡት ድርጅት ጋር እንዲገናኙ ያስችልዎታል።",
      om: "Ergaan deeggarsaa odeeffannoo qoodamu ilaaltee erga hayyama ifaa kennitee booda qofa dhaabbata filatteen wal si qunnamsiisa.",
    };
    return { reply: `${base[language]} ${demoClause[language]}`, immediateDangerDetected: false };
  }

  if (/gender|what is|gbv|violence|በጾታ|koorniyaa/.test(text)) {
    const base: Record<AiLanguage, string> = {
      en: "Gender-based violence (GBV) is harm directed at someone because of their gender, including physical, sexual, emotional, economic, digital violence, and harmful practices. It is never the survivor's fault. Safety Resources explains these forms in plain language.",
      am: "በጾታ ላይ የተመሠረተ ጥቃት በጾታ ምክንያት የሚደርስ አካላዊ፣ ወሲባዊ፣ ስሜታዊ፣ ኢኮኖሚያዊ ወይም ዲጂታል ጉዳት ነው። ጥፋቱ የተጎጂው አይደለም።",
      om: "Miidhaan koorniyaa sababa koorniyaa irratti hundaaʼuun qaamaa, saalaa, miiraa, dinagdee ykn dijitaalaan geessifamu dha. Yakka nama miidhamee miti.",
    };
    return { reply: `${base[language]} ${demoClause[language]}`, immediateDangerDetected: false };
  }

  const general: Record<AiLanguage, string> = {
    en: "You deserve dignity, safety, and respect. You can explore Healthcare, Psychosocial Support, Legal and Justice, or Safety and Protection in Find Support, learn about your options in Safety Resources, or try Confidential Reporting without sharing your name.",
    am: "ክብር፣ ደህንነት እና እንክብካቤ ይገባዎታል። በድጋፍ ማውጫው የሕክምና፣ የሥነ ልቦና፣ የሕግ እና የደህንነት አገልግሎቶችን ማሰስ ወይም ስምዎን ሳይገልጹ ሚስጥራዊ ሪፖርት መሞከር ይችላሉ።",
    om: "Kabajni, nageenyii fi kunuunsi siif mala. Tarree Deeggarsaa keessatti tajaajila yaalaa, xiinsammuu, seeraa fi eegumsaa ilaaluu ykn maqaa kee osoo hin himin gabaasa iccitii yaaluu dandeessa.",
  };
  return { reply: `${general[language]} ${demoClause[language]}`, immediateDangerDetected: false };
}

export function createDefaultAiClient(): AiClient | null {
  if (env.GEMINI_API_KEY) {
    return {
      async generate({ systemPrompt, message, history }) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 12_000);
        try {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.GEMINI_MODEL)}:generateContent`;
          const contents = [
            ...history.map((h) => ({
              role: h.role === "assistant" ? "model" : "user",
              parts: [{ text: redactPotentialPii(h.text) }],
            })),
            { role: "user", parts: [{ text: redactPotentialPii(message) }] },
          ];
          const res = await fetch(url, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": env.GEMINI_API_KEY,
            },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemPrompt }] },
              contents,
              generationConfig: { temperature: 0.4, maxOutputTokens: 1024 },
            }),
            signal: controller.signal,
          });
          if (!res.ok) {
            logger.warn({ status: res.status }, "Gemini API returned non-200 status; using fallback");
            return null;
          }
          const json = (await res.json()) as {
            candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
          };
          const parts = json.candidates?.[0]?.content?.parts ?? [];
          const text = parts
            .filter((p) => !p.thought && typeof p.text === "string")
            .map((p) => p.text)
            .join("")
            .trim();
          return text || null;
        } catch {
          return null;
        } finally {
          clearTimeout(timer);
        }
      },
    };
  }

  if (env.AI_API_KEY) {
    return {
      async generate({ systemPrompt, message, history }) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 12_000);
        try {
          const res = await fetch(env.AI_API_URL, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${env.AI_API_KEY}`,
            },
            body: JSON.stringify({
              model: env.AI_MODEL,
              temperature: 0.4,
              max_tokens: 450,
              messages: [
                { role: "system", content: systemPrompt },
                ...history.map((h) => ({
                  role: h.role,
                  content: redactPotentialPii(h.text),
                })),
                { role: "user", content: redactPotentialPii(message) },
              ],
            }),
            signal: controller.signal,
          });
          if (!res.ok) return null;
          const json = (await res.json()) as {
            choices?: { message?: { content?: string } }[];
          };
          const text = json.choices?.[0]?.message?.content?.trim();
          return text || null;
        } catch {
          return null;
        } finally {
          clearTimeout(timer);
        }
      },
    };
  }

  return null;
}

export async function generateAiReply(
  input: { message: string; language: AiLanguage; history: { role: "user" | "assistant"; text: string }[] },
  services: PublicServiceItem[],
  aiClient: AiClient | null,
): Promise<AiReply> {
  const immediateDangerDetected = detectImmediateDanger(input.message);

  if (aiClient) {
    const systemPrompt = buildSystemPrompt(input.language, services);
    const liveText = await aiClient.generate({
      systemPrompt,
      message: input.message,
      history: input.history,
    });
    if (liveText) {
      const reply = immediateDangerDetected
        ? `${IMMEDIATE_DANGER_TEXT[input.language]}\n\n${liveText}`
        : liveText;
      return {
        reply,
        language: input.language,
        mode: "live",
        isFallback: false,
        immediateDangerDetected,
        disclaimer: DISCLAIMERS[input.language],
      };
    }
  }

  const fallback = buildFallbackResponse(input.message, input.language, services);
  return {
    reply: fallback.reply,
    language: input.language,
    mode: "fallback_demo",
    isFallback: true,
    immediateDangerDetected: fallback.immediateDangerDetected,
    disclaimer: DISCLAIMERS[input.language],
  };
}
