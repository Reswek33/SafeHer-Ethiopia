import { z } from "zod";
import { serviceCategorySchema } from "../services/schemas.js";

export const idParamSchema = z.object({
  id: z.string().trim().min(1).max(64),
});

export const updateOrgProfileSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    location: z.string().trim().min(2).max(150).optional(),
    description: z.string().trim().min(2).max(600).optional(),
    hours: z.string().trim().min(2).max(120).optional(),
    contact: z.string().trim().min(2).max(200).optional(),
    acceptingReferrals: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one profile field to update.",
  });

export const orgServiceCreateSchema = z.object({
  name: z.string().trim().min(2, "Service name is required.").max(100),
  category: serviceCategorySchema.optional(),
  available: z.boolean().optional().default(true),
});

export const orgServiceUpdateSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    category: serviceCategorySchema.optional(),
    available: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update.",
  });

export const updateReferralStatusSchema = z.object({
  status: z
    .string()
    .trim()
    .toUpperCase()
    .pipe(z.enum(["ACCEPTED", "DECLINED", "COMPLETED"])),
});

export const updateEmergencyStatusSchema = z.object({
  status: z
    .string()
    .trim()
    .toUpperCase()
    .pipe(z.enum(["RECEIVED", "ASSIGNED", "IN_PROGRESS", "RESOLVED"])),
});

export const adminCreateOrgSchema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]{2,64}$/, "Slug must use lowercase letters, numbers, or hyphens.")
    .optional(),
  name: z.string().trim().min(2).max(100),
  category: serviceCategorySchema,
  location: z.string().trim().min(2).max(150),
  description: z.string().trim().min(2).max(600),
  hours: z.string().trim().min(2).max(120).optional().default("By appointment (sample)"),
  contact: z
    .string()
    .trim()
    .min(2)
    .max(200)
    .optional()
    .default("Not available — fictional provider"),
  verification: z.enum(["PENDING", "VERIFIED", "SUSPENDED"]).optional().default("PENDING"),
  acceptingReferrals: z.boolean().optional().default(true),
  isFictionalDemo: z.boolean().optional().default(true),
  account: z
    .object({
      email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
      displayName: z.string().trim().min(2).max(100).optional(),
      password: z.string().min(12, "Use at least 12 characters.").max(128),
    })
    .optional(),
});

export const adminUpdateOrgSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    category: serviceCategorySchema.optional(),
    location: z.string().trim().min(2).max(150).optional(),
    description: z.string().trim().min(2).max(600).optional(),
    hours: z.string().trim().min(2).max(120).optional(),
    contact: z.string().trim().min(2).max(200).optional(),
    verification: z.enum(["PENDING", "VERIFIED", "SUSPENDED"]).optional(),
    acceptingReferrals: z.boolean().optional(),
    isFictionalDemo: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update.",
  });

export const adminCreateServiceSchema = z.object({
  organizationId: z.string().trim().min(1).max(64),
  name: z.string().trim().min(2).max(100),
  category: serviceCategorySchema,
  available: z.boolean().optional().default(true),
});

export const adminUpdateServiceSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    category: serviceCategorySchema.optional(),
    available: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update.",
  });

export const adminAssignEmergencySchema = z.object({
  organizationId: z.string().trim().min(1, "Select an organization.").max(64),
});
