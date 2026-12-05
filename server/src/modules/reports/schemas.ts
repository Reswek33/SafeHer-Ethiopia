import { z } from "zod";
import type { DangerAnswer, ReportCategory, ReportNeed } from "../../store/types.js";

const categoryMap: Record<string, ReportCategory> = {
  physical: "PHYSICAL",
  "physical violence": "PHYSICAL",
  sexual: "SEXUAL",
  "sexual violence": "SEXUAL",
  domestic: "DOMESTIC",
  "domestic violence": "DOMESTIC",
  emotional: "EMOTIONAL",
  "emotional violence": "EMOTIONAL",
  "emotional or psychological abuse": "EMOTIONAL",
  economic: "ECONOMIC",
  "economic violence": "ECONOMIC",
  "economic abuse": "ECONOMIC",
  digital: "DIGITAL",
  "digital violence": "DIGITAL",
  harmful: "HARMFUL",
  "harmful practices": "HARMFUL",
  other: "OTHER",
};

const needMap: Record<string, ReportNeed> = {
  medical: "MEDICAL",
  healthcare: "MEDICAL",
  legal: "LEGAL",
  psychological: "PSYCHOLOGICAL",
  psychosocial: "PSYCHOLOGICAL",
  shelter: "SHELTER",
  emergency: "EMERGENCY",
  other: "OTHER",
};

export const createReportSchema = z
  .object({
    category: z
      .string()
      .trim()
      .max(60)
      .optional()
      .default("")
      .transform((val, ctx): ReportCategory | null => {
        if (!val) return null;
        const mapped = categoryMap[val.toLowerCase()];
        if (!mapped) {
          ctx.addIssue({ code: "custom", message: "Invalid incident category." });
          return z.NEVER;
        }
        return mapped;
      }),
    description: z.string().trim().max(2000).optional().default(""),
    when: z.string().trim().max(64).optional(),
    approximateDate: z.string().trim().max(64).optional(),
    where: z.string().trim().max(200).optional(),
    generalLocation: z.string().trim().max(200).optional(),
    danger: z.union([z.enum(["yes", "no", "YES", "NO", "UNSPECIFIED", ""]), z.boolean()]).optional(),
    immediateDanger: z.union([z.enum(["yes", "no", "YES", "NO", "UNSPECIFIED", ""]), z.boolean()]).optional(),
    needs: z
      .array(
        z
          .string()
          .trim()
          .max(40)
          .transform((val, ctx): ReportNeed => {
            const mapped = needMap[val.toLowerCase()];
            if (!mapped) {
              ctx.addIssue({ code: "custom", message: "Invalid requested support category." });
              return z.NEVER;
            }
            return mapped;
          }),
      )
      .max(10)
      .optional()
      .default([]),
    requestedSupportCategories: z
      .array(
        z
          .string()
          .trim()
          .max(40)
          .transform((val, ctx): ReportNeed => {
            const mapped = needMap[val.toLowerCase()];
            if (!mapped) {
              ctx.addIssue({ code: "custom", message: "Invalid requested support category." });
              return z.NEVER;
            }
            return mapped;
          }),
      )
      .max(10)
      .optional(),
    anonymous: z.boolean().optional(),
    isAnonymous: z.boolean().optional(),
    contact: z.string().trim().max(120).optional(),
    contactInfo: z.string().trim().max(120).optional(),
    contactAllowed: z.boolean().optional().default(false),
    consent: z.literal(true, {
      message: "Explicit consent is required before submitting a confidential report.",
    }),
    language: z.enum(["en", "am", "om"]).optional().default("en"),
    consentTextVersion: z.string().trim().max(40).optional().default("v1"),
  })
  .transform((data) => {
    const rawDanger = data.immediateDanger ?? data.danger ?? "";
    let immediateDanger: DangerAnswer = "UNSPECIFIED";
    if (rawDanger === true || rawDanger === "yes" || rawDanger === "YES") immediateDanger = "YES";
    else if (rawDanger === false || rawDanger === "no" || rawDanger === "NO") immediateDanger = "NO";

    const isAnonymous = data.isAnonymous ?? data.anonymous ?? true;
    const rawContact = (data.contactInfo ?? data.contact ?? "").trim();
    const rawWhen = (data.approximateDate ?? data.when ?? "").trim();
    const rawWhere = (data.generalLocation ?? data.where ?? "").trim();
    const needs = Array.from(new Set(data.requestedSupportCategories ?? data.needs));

    let occurredOn: Date | null = null;
    if (rawWhen) {
      const parsed = Date.parse(rawWhen);
      if (!Number.isNaN(parsed)) occurredOn = new Date(parsed);
    }

    return {
      category: data.category,
      description: data.description,
      occurredOn,
      location: rawWhere,
      immediateDanger,
      needs,
      isAnonymous,
      contact: isAnonymous ? "" : rawContact,
      contactAllowed: isAnonymous ? false : data.contactAllowed,
      language: data.language,
      consentTextVersion: data.consentTextVersion,
    };
  });

export const reportReferenceParamsSchema = z.object({
  reference: z
    .string()
    .trim()
    .regex(/^RPT-(?:DEMO-)?[A-F0-9]{6,16}$/i, "Invalid report reference format.")
    .transform((v) => v.toUpperCase()),
});

export type CreateReportBody = z.infer<typeof createReportSchema>;
