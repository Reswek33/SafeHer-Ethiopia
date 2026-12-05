import { z } from "zod";
import type { ContactMethod, EmergencyCategory, EmergencyStatus } from "../../store/types.js";

const categoryMap: Record<string, EmergencyCategory> = {
  physical: "PHYSICAL_DANGER",
  "physical danger": "PHYSICAL_DANGER",
  physical_danger: "PHYSICAL_DANGER",
  sexual: "SEXUAL_VIOLENCE",
  "sexual violence": "SEXUAL_VIOLENCE",
  sexual_violence: "SEXUAL_VIOLENCE",
  stalking: "STALKING_THREATS",
  "stalking and threats": "STALKING_THREATS",
  stalking_threats: "STALKING_THREATS",
  other: "OTHER",
  "other emergency": "OTHER",
};

const contactMethodMap: Record<string, ContactMethod> = {
  none: "NONE",
  phone: "PHONE",
  sms: "SMS",
  email: "EMAIL",
};

export const EMERGENCY_STATUS_LABELS: Record<EmergencyStatus, string> = {
  SUBMITTED: "Submitted",
  RECEIVED: "Received",
  ASSIGNED: "Assigned",
  IN_PROGRESS: "Assistance in Progress",
  RESOLVED: "Resolved",
};

export const createEmergencySchema = z
  .object({
    category: z
      .string()
      .trim()
      .min(1, "Choose an emergency category.")
      .max(60)
      .transform((val, ctx): EmergencyCategory => {
        const mapped = categoryMap[val.toLowerCase()];
        if (!mapped) {
          ctx.addIssue({ code: "custom", message: "Choose an emergency category." });
          return z.NEVER;
        }
        return mapped;
      }),
    description: z.string().trim().max(500).optional().default(""),
    location: z.string().trim().max(200).optional(),
    generalLocation: z.string().trim().max(200).optional(),
    shareLocation: z.boolean().optional().default(false),
    coordinates: z
      .object({
        latitude: z.number().min(-90).max(90),
        longitude: z.number().min(-180).max(180),
      })
      .nullable()
      .optional()
      .default(null),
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
    contact: z.string().trim().max(200).optional(),
    contactInfo: z.string().trim().max(200).optional(),
    consent: z.literal(true, {
      message: "Explicit consent is required before submitting an emergency request.",
    }),
    language: z.enum(["en", "am", "om"]).optional().default("en"),
    consentTextVersion: z.string().trim().max(40).optional().default("v1"),
  })
  .superRefine((data, ctx) => {
    const contact = (data.contactInfo ?? data.contact ?? "").trim();
    if (contact && data.contactMethod === "NONE") {
      ctx.addIssue({
        code: "custom",
        path: ["contact"],
        message: "Choose a preferred contact method, or leave contact information blank.",
      });
    }
    if (contact && data.contactMethod === "EMAIL" && !z.email().safeParse(contact).success) {
      ctx.addIssue({
        code: "custom",
        path: ["contact"],
        message: "Enter a valid email address or leave this optional field blank.",
      });
    }
    if (
      contact &&
      (data.contactMethod === "PHONE" || data.contactMethod === "SMS") &&
      !/^[+\d\s().-]{5,40}$/.test(contact)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["contact"],
        message: "Enter a valid phone number or leave this optional field blank.",
      });
    }
  })
  .transform((data) => {
    const location = (data.generalLocation ?? data.location ?? "").trim();
    const contact = (data.contactInfo ?? data.contact ?? "").trim();
    return {
      category: data.category,
      description: data.description,
      location,
      shareLocation: data.shareLocation,
      coordinates: data.shareLocation ? data.coordinates : null,
      contactMethod: data.contactMethod,
      contact,
      language: data.language,
      consentTextVersion: data.consentTextVersion,
    };
  });

export const emergencyReferenceParamsSchema = z.object({
  reference: z
    .string()
    .trim()
    .regex(/^SOS-(?:DEMO-)?[A-F0-9]{6,16}$/i, "Invalid emergency reference format.")
    .transform((v) => v.toUpperCase()),
});

export type CreateEmergencyBody = z.infer<typeof createEmergencySchema>;
