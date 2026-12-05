import { Router } from "express";
import type { RequestHandler } from "express";
import { env } from "../../config/env.js";
import { notFound } from "../../lib/errors.js";
import { validateParams, validateQuery } from "../../middleware/validate.js";
import type { AppStore, PublicServiceItem, ServiceCategory } from "../../store/types.js";
import {
  CATEGORY_METADATA,
  listServicesQuerySchema,
  serviceIdParamsSchema,
} from "./schemas.js";

function formatPublicService(item: PublicServiceItem) {
  const meta = CATEGORY_METADATA[item.category];
  return {
    id: item.id,
    organizationId: item.organizationId,
    organizationName: item.organizationName,
    organizationSlug: item.organizationSlug,
    name: item.name,
    category: meta.label,
    categoryEnum: meta.enum,
    categoryKey: meta.key,
    description: item.description,
    location: item.location,
    contactInfo: item.contactInfo,
    openingHours: item.openingHours,
    available: item.available,
    acceptingReferrals: item.acceptingReferrals,
    verificationStatus: item.verificationStatus,
    verified: item.verificationStatus === "VERIFIED" && !item.isFictionalDemo,
    isFictionalDemo: item.isFictionalDemo,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

export function createServicesRouter(store: AppStore): Router {
  const router = Router();
  const includeDemo = env.DEMONSTRATION_MODE;

  const listServices: RequestHandler = async (_req, res) => {
    const query = (res.locals["query"] ?? {}) as {
      q?: string;
      category?: ServiceCategory;
      location?: string;
    };
    const items = await store.listPublicServices({
      ...(query.q ? { q: query.q } : {}),
      ...(query.category ? { category: query.category } : {}),
      ...(query.location ? { location: query.location } : {}),
      includeDemo,
    });
    res.json({
      services: items.map(formatPublicService),
      total: items.length,
      demonstrationMode: includeDemo,
    });
  };

  const listCategories: RequestHandler = async (_req, res) => {
    const all = await store.listPublicServices({ includeDemo });
    const categories = (Object.keys(CATEGORY_METADATA) as ServiceCategory[]).map((cat) => {
      const meta = CATEGORY_METADATA[cat];
      return {
        enum: meta.enum,
        key: meta.key,
        label: meta.label,
        count: all.filter((s) => s.category === cat).length,
      };
    });
    res.json({ categories });
  };

  const listLocations: RequestHandler = async (_req, res) => {
    const locations = await store.listPublicLocations(includeDemo);
    res.json({ locations });
  };

  const getService: RequestHandler = async (req, res) => {
    const id = String(req.params["id"] ?? "");
    const item = await store.getPublicServiceById(id, includeDemo);
    if (!item) throw notFound("Support service not found");
    res.json({ service: formatPublicService(item) });
  };

  router.get("/", validateQuery(listServicesQuerySchema), listServices);
  router.get("/categories", listCategories);
  router.get("/locations", listLocations);
  router.get("/:id", validateParams(serviceIdParamsSchema), getService);

  return router;
}
