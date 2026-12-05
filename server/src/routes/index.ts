import { Router } from "express";
import type { DatabaseCheck } from "../lib/db-health.js";
import { createAiRouter } from "../modules/ai/routes.js";
import type { AiClient } from "../modules/ai/service.js";
import { createAuthRouter } from "../modules/auth/routes.js";
import { createEmergencyRouter } from "../modules/emergency/routes.js";
import { createAdminRouter } from "../modules/organizations/adminRoutes.js";
import {
  createOrganizationDashboardRouter,
  createOrganizationRouter,
} from "../modules/organizations/routes.js";
import { createReferralsRouter } from "../modules/referrals/routes.js";
import { createReportsRouter } from "../modules/reports/routes.js";
import { createServicesRouter } from "../modules/services/routes.js";
import type { AppStore } from "../store/types.js";
import { healthRouter } from "./health.js";

export interface ApiRouterDeps {
  checkDatabase: DatabaseCheck;
  store: AppStore;
  loginRateLimit?: { windowMs: number; max: number };
  aiClient?: AiClient | null;
}

/** API router, mounted at /api (and /api/v1). */
export function createApiRouter(deps: ApiRouterDeps): Router {
  const router = Router();
  router.use(healthRouter(deps.checkDatabase));
  router.use(
    "/auth",
    createAuthRouter({
      store: deps.store,
      ...(deps.loginRateLimit ? { loginRateLimit: deps.loginRateLimit } : {}),
    }),
  );
  router.use("/services", createServicesRouter(deps.store));
  router.use("/reports", createReportsRouter(deps.store));
  router.use("/emergency-requests", createEmergencyRouter(deps.store));
  router.use("/referrals", createReferralsRouter(deps.store));
  router.use("/ai", createAiRouter({ store: deps.store, ...(deps.aiClient !== undefined ? { aiClient: deps.aiClient } : {}) }));
  router.use("/org", createOrganizationRouter(deps.store));
  router.use("/organization", createOrganizationDashboardRouter(deps.store));
  router.use("/admin", createAdminRouter(deps.store));
  return router;
}
