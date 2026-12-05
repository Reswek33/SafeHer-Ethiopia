import { z } from "zod";
import type { ContactMethod } from "../../store/types.js";

const contactMethodMap: Record<string, ContactMethod> = {
  none: "NONE",
  phone: "PHONE",
  sms: "SMS",
  email: "EMAIL",
};

export const createReferralSchema = z
  .object({
    organizationId: z.string().trim().min(1).max(64).optional(),
    providerId: z.string().trim().min(1).max(64).optional(),
    serviceId: z.string().trim().min(1).max(64).optional(),
    service: z.string().trim().min(1).max(120).optional(),
    serviceName: z.string().trim().min(1).max(120).optional(),
    contactMethod: z
      .string()
      .trim()
      .optional()
      .default("none")
      .transform((val, ctx): ContactMethod => {
        const mapped = contactMethodMap[val.toLowerCase()];
        if (!mapped) {
          ctx.addIssue({ code: "custom", message: "Invalid preferred contact method." });
          return z.NEVER;
        }
        return mapped;
      }),
    contact: z.string().trim().max(200).optional().default(""),
    consent: z.literal(true, {
      message: "Informed consent is required before creating a referral.",
    }),
    language: z.enum(["en", "am", "om"]).optional().default("en"),
    consentTextVersion: z.string().trim().max(40).optional().default("v1"),
  })
  .superRefine((data, ctx) => {
    if (!data.organizationId && !data.providerId) {
      ctx.addIssue({
        code: "custom",
        path: ["organizationId"],
        message: "Select a support organization.",
      });
    }
    if (!data.serviceId && !data.service && !data.serviceName) {
      ctx.addIssue({
        code: "custom",
        path: ["serviceId"],
        message: "Select an available service.",
      });
    }
    const contact = data.contact.trim();
    if (contact && data.contactMethod === "NONE") {
      ctx.addIssue({
        code: "custom",
        path: ["contact"],
        message: "Choose a contact method or leave contact information blank.",
      });
    }
  })
  .transform((data) => ({
    organizationId: (data.organizationId ?? data.providerId ?? "").trim(),
    serviceId: data.serviceId?.trim() || undefined,
    serviceName: (data.serviceName ?? data.service ?? "").trim() || undefined,
    contactMethod: data.contactMethod,
    contact: data.contact.trim(),
    language: data.language,
    consentTextVersion: data.consentTextVersion,
  }));

export const referralReferenceParamsSchema = z.object({
  reference: z
    .string()
    .trim()
    .regex(/^(?:DEMO|REF)-[A-F0-9]{6,16}$/i, "Invalid referral reference format.")
    .transform((v) => v.toUpperCase()),
});

export type CreateReferralBody = z.infer<typeof createReferralSchema>;
