import { z } from "zod";
import type { ServiceCategory } from "../../store/types.js";

export const CATEGORY_METADATA: Record<
  ServiceCategory,
  { enum: ServiceCategory; key: "medical" | "psychological" | "legal" | "protection"; label: string }
> = {
  MEDICAL: { enum: "MEDICAL", key: "medical", label: "Healthcare" },
  PSYCHOLOGICAL: {
    enum: "PSYCHOLOGICAL",
    key: "psychological",
    label: "Psychosocial Support",
  },
  LEGAL: { enum: "LEGAL", key: "legal", label: "Legal and Justice" },
  PROTECTION: {
    enum: "PROTECTION",
    key: "protection",
    label: "Safety and Protection",
  },
};

export function normalizeCategory(input: string | undefined): ServiceCategory | undefined {
  if (!input) return undefined;
  const v = input.trim().toLowerCase();
  if (!v) return undefined;
  if (v === "medical" || v === "healthcare" || v === "medical support") return "MEDICAL";
  if (
    v === "psychological" ||
    v === "psychosocial" ||
    v === "psychosocial support" ||
    v === "psychological support"
  ) {
    return "PSYCHOLOGICAL";
  }
  if (v === "legal" || v === "legal and justice" || v === "legal assistance") return "LEGAL";
  if (v === "protection" || v === "safety and protection" || v === "safety & protection") {
    return "PROTECTION";
  }
  return undefined;
}

export const serviceCategorySchema = z
  .string()
  .trim()
  .transform((val, ctx) => {
    const normalized = normalizeCategory(val);
    if (!normalized) {
      ctx.addIssue({
        code: "custom",
        message: "Category must be Healthcare, Psychosocial Support, Legal and Justice, or Safety and Protection.",
      });
      return z.NEVER;
    }
    return normalized;
  });

export const listServicesQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  category: z
    .string()
    .trim()
    .max(60)
    .optional()
    .transform((val, ctx) => {
      if (!val) return undefined;
      const normalized = normalizeCategory(val);
      if (!normalized) {
        ctx.addIssue({ code: "custom", message: "Invalid support category filter." });
        return z.NEVER;
      }
      return normalized;
    }),
  location: z.string().trim().max(120).optional(),
});

export const serviceIdParamsSchema = z.object({
  id: z.string().trim().min(1).max(64),
});
