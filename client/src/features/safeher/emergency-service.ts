import { z } from "zod";

export const emergencyCategories = ["physical", "sexual", "stalking", "other"] as const;
export const emergencyStatuses = ["Submitted", "Received", "Assigned", "Assistance in Progress", "Resolved"] as const;
export const emergencySchema = z.object({
  category: z.enum(emergencyCategories, { message: "Choose an emergency category." }),
  description: z.string().trim().max(500),
  location: z.string().trim().max(200),
  shareLocation: z.boolean(),
  coordinates: z.object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) }).nullable(),
  contactMethod: z.enum(["none", "phone", "sms", "email"]),
  contact: z.string().trim().max(200),
  consent: z.literal(true, { message: "Please give consent before creating a demo request." }),
}).superRefine((data, ctx) => {
  if (data.contact && data.contactMethod === "none") ctx.addIssue({ code: "custom", path: ["contact"], message: "Choose a preferred contact method, or leave contact information blank." });
  if (data.contact && data.contactMethod === "email" && !z.email().safeParse(data.contact).success) ctx.addIssue({ code: "custom", path: ["contact"], message: "Enter a valid email address or leave this optional field blank." });
  if (data.contact && (data.contactMethod === "phone" || data.contactMethod === "sms") && !/^[+\d\s().-]{5,40}$/.test(data.contact)) ctx.addIssue({ code: "custom", path: ["contact"], message: "Enter a valid phone number or leave this optional field blank." });
});
export interface EmergencyDraft {
  category: string;
  description: string;
  location: string;
  shareLocation: boolean;
  coordinates: { latitude: number; longitude: number } | null;
  contactMethod: "none" | "phone" | "sms" | "email";
  contact: string;
  consent: boolean;
}
export interface EmergencyReceipt {
  reference: string;
  submittedAt: string;
  status: typeof emergencyStatuses[number];
  demo: true;
  notified: false;
}
export function emptyEmergency(): EmergencyDraft {
  return { category: "", description: "", location: "", shareLocation: false, coordinates: null, contactMethod: "none", contact: "", consent: false };
}
export function createEmergencyDemo(input: unknown): EmergencyReceipt {
  emergencySchema.parse(input);
  // Only non-sensitive receipt metadata leaves the form. No outbound request or status simulation.
  return { reference: `SOS-DEMO-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, submittedAt: new Date().toISOString(), status: "Submitted", demo: true, notified: false };
}
export interface EmergencySupportEntry {
  id: string;
  name: string;
  type: "Medical care" | "Safety and protection";
  description: string;
  fictional: boolean;
  verified: boolean;
  phone: string | null;
}
export const emergencySupport: EmergencySupportEntry[] = [
  { id: "em-medical", name: "Selam Care Centre", type: "Medical care", description: "Fictional example of urgent medical consultation and compassionate care.", fictional: true, verified: false, phone: null },
  { id: "em-protection", name: "Safe Haven Women’s Centre", type: "Safety and protection", description: "Fictional example of safety planning and protection support.", fictional: true, verified: false, phone: null },
];
export function canContactEmergencySupport(entry: EmergencySupportEntry): boolean {
  return !entry.fictional && entry.verified && !!entry.phone && /^\+?\d{3,15}$/.test(entry.phone);
}