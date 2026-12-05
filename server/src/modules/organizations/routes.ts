import { Router } from "express";
import type { Request, RequestHandler } from "express";
import { env } from "../../config/env.js";
import { recordAudit } from "../../lib/audit.js";
import { AppError, badRequest, forbidden, notFound } from "../../lib/errors.js";
import { createRequireAuth, getAuth, requireCsrf, requireRole } from "../../middleware/auth.js";
import { validateBody, validateParams } from "../../middleware/validate.js";
import type {
  AppStore,
  EmergencyStatus,
  OrganizationReferralItem,
  ReferralStatus,
} from "../../store/types.js";
import { EMERGENCY_STATUS_LABELS } from "../emergency/schemas.js";
import {
  idParamSchema,
  orgServiceCreateSchema,
  orgServiceUpdateSchema,
  updateEmergencyStatusSchema,
  updateOrgProfileSchema,
  updateReferralStatusSchema,
} from "./schemas.js";

function requireOrgId(req: Request): { userId: string; orgId: string } {
  const { user } = getAuth(req);
  if (!user.organization) {
    throw new AppError(403, "FORBIDDEN", "This account is not linked to an organization.");
  }
  return { userId: user.id, orgId: user.organization.id };
}

function formatOrgReferral(item: OrganizationReferralItem) {
  return {
    id: item.id,
    reference: item.reference,
    organizationId: item.organizationId,
    providerId: item.organizationId,
    serviceId: item.serviceId,
    service: item.serviceName,
    status: item.status.toLowerCase(),
    statusCode: item.status,
    contactMethod: item.contactMethod.toLowerCase(),
    hasContact: item.hasContact,
    contact: item.contact,
    isDemo: item.isDemo,
    date: item.createdAt.toISOString().slice(0, 10),
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}

const VALID_REFERRAL_TRANSITIONS: Record<ReferralStatus, ReferralStatus[]> = {
  PENDING: ["ACCEPTED", "DECLINED"],
  ACCEPTED: ["COMPLETED"],
  COMPLETED: [],
  DECLINED: [],
  CANCELLED: [],
};

const VALID_EMERGENCY_TRANSITIONS: Record<EmergencyStatus, EmergencyStatus[]> = {
  SUBMITTED: ["RECEIVED", "ASSIGNED"],
  RECEIVED: ["ASSIGNED", "IN_PROGRESS", "RESOLVED"],
  ASSIGNED: ["IN_PROGRESS", "RESOLVED"],
  IN_PROGRESS: ["RESOLVED"],
  RESOLVED: [],
};

/**
 * Legacy minimal org router mounted at /api/org (kept so existing /api/org/profile checks pass
 * while /api/org/emergency-requests remains 404).
 */
export function createOrganizationRouter(store: AppStore): Router {
  const router = Router();
  const requireAuth = createRequireAuth(store);

  const profile: RequestHandler = async (req, res) => {
    const { orgId } = requireOrgId(req);
    const organization = await store.getOrganization(orgId);
    if (!organization) throw notFound("Organization not found");
    res.json({ organization });
  };

  router.get("/profile", requireAuth, requireRole("ORGANIZATION"), profile);
  return router;
}

/**
 * Full organization-scoped dashboard API mounted at /api/organization.
 * Every query derives organizationId solely from the authenticated session.
 */
export function createOrganizationDashboardRouter(store: AppStore): Router {
  const router = Router();
  const requireAuth = createRequireAuth(store);
  const orgOnly = [requireAuth, requireRole("ORGANIZATION")] as const;
  const orgWrite = [requireAuth, requireCsrf, requireRole("ORGANIZATION")] as const;

  const overview: RequestHandler = async (req, res) => {
    const { orgId } = requireOrgId(req);
    const data = await store.getOrganizationOverview(orgId);
    if (!data) throw notFound("Organization not found");
    res.json({ overview: data });
  };

  const getProfile: RequestHandler = async (req, res) => {
    const { orgId } = requireOrgId(req);
    const organization = await store.getOrganization(orgId);
    if (!organization) throw notFound("Organization not found");
    res.json({ organization });
  };

  const updateProfile: RequestHandler = async (req, res) => {
    const { userId, orgId } = requireOrgId(req);
    const body = req.body as Partial<{
      name: string;
      location: string;
      description: string;
      hours: string;
      contact: string;
      acceptingReferrals: boolean;
    }>;
    const updated = await store.updateOrganizationProfile(orgId, body);
    if (!updated) throw notFound("Organization not found");
    await recordAudit(store, {
      actorId: userId,
      action: "organization.profile.updated",
      entityType: "Organization",
      entityId: orgId,
    });
    res.json({ organization: updated });
  };

  const listServices: RequestHandler = async (req, res) => {
    const { orgId } = requireOrgId(req);
    const services = await store.listOrganizationServices(orgId);
    res.json({ services });
  };

  const createService: RequestHandler = async (req, res) => {
    const { userId, orgId } = requireOrgId(req);
    const org = await store.getOrganization(orgId);
    if (!org) throw notFound("Organization not found");
    const body = req.body as {
      name: string;
      category?: "MEDICAL" | "LEGAL" | "PSYCHOLOGICAL" | "PROTECTION";
      available: boolean;
    };
    const service = await store.createOrganizationService(orgId, {
      name: body.name,
      category: body.category ?? org.category,
      available: body.available,
    });
    await recordAudit(store, {
      actorId: userId,
      action: "organization.service.created",
      entityType: "SupportService",
      entityId: service.id,
      metadata: { organizationId: orgId },
    });
    res.status(201).json({ service });
  };

  const updateService: RequestHandler = async (req, res) => {
    const { userId, orgId } = requireOrgId(req);
    const serviceId = String(req.params["id"] ?? "");
    const body = req.body as Partial<{
      name: string;
      category: "MEDICAL" | "LEGAL" | "PSYCHOLOGICAL" | "PROTECTION";
      available: boolean;
    }>;
    const updated = await store.updateOrganizationService(orgId, serviceId, body);
    if (!updated) throw notFound("Service not found for this organization.");
    await recordAudit(store, {
      actorId: userId,
      action: "organization.service.updated",
      entityType: "SupportService",
      entityId: serviceId,
      metadata: { organizationId: orgId },
    });
    res.json({ service: updated });
  };

  const deleteService: RequestHandler = async (req, res) => {
    const { userId, orgId } = requireOrgId(req);
    const serviceId = String(req.params["id"] ?? "");
    const deleted = await store.deleteOrganizationService(orgId, serviceId);
    if (!deleted) throw notFound("Service not found for this organization.");
    await recordAudit(store, {
      actorId: userId,
      action: "organization.service.deleted",
      entityType: "SupportService",
      entityId: serviceId,
      metadata: { organizationId: orgId },
    });
    res.status(204).end();
  };

  const listReferrals: RequestHandler = async (req, res) => {
    const { orgId } = requireOrgId(req);
    const rows = await store.listOrganizationReferrals(orgId);
    res.json({ referrals: rows.map(formatOrgReferral) });
  };

  const getReferral: RequestHandler = async (req, res) => {
    const { orgId } = requireOrgId(req);
    const id = String(req.params["id"] ?? "");
    const row = await store.getOrganizationReferral(orgId, id);
    if (!row) throw notFound("Referral not found for this organization.");
    res.json({ referral: formatOrgReferral(row) });
  };

  const updateReferralStatus: RequestHandler = async (req, res) => {
    const { userId, orgId } = requireOrgId(req);
    const id = String(req.params["id"] ?? "");
    const { status } = req.body as { status: ReferralStatus };
    const existing = await store.getOrganizationReferral(orgId, id);
    if (!existing) throw notFound("Referral not found for this organization.");
    if (!VALID_REFERRAL_TRANSITIONS[existing.status].includes(status)) {
      throw badRequest(
        `Cannot transition referral from ${existing.status} to ${status}.`,
        "INVALID_STATUS_TRANSITION",
      );
    }
    const updated = await store.updateOrganizationReferralStatus(orgId, id, status);
    if (!updated) throw notFound("Referral not found for this organization.");
    await recordAudit(store, {
      actorId: userId,
      action: "referral.status.updated",
      entityType: "Referral",
      entityId: existing.reference,
      metadata: { organizationId: orgId, from: existing.status, to: status },
    });
    res.json({ referral: formatOrgReferral(updated) });
  };

  const listEmergencies: RequestHandler = async (req, res) => {
    const { orgId } = requireOrgId(req);
    const items = await store.listAssignedEmergencyRequests(orgId);
    res.json({
      emergencyRequests: items.map((item) => ({
        ...item,
        statusLabel: EMERGENCY_STATUS_LABELS[item.status],
      })),
    });
  };

  const getEmergency: RequestHandler = async (req, res) => {
    const { orgId } = requireOrgId(req);
    const id = String(req.params["id"] ?? "");
    const item = await store.getAssignedEmergencyRequest(orgId, id);
    if (!item) throw notFound("Emergency request not found for this organization.");
    res.json({
      emergencyRequest: {
        ...item,
        statusLabel: EMERGENCY_STATUS_LABELS[item.status],
      },
    });
  };

  const updateEmergencyStatus: RequestHandler = async (req, res) => {
    const { userId, orgId } = requireOrgId(req);
    const id = String(req.params["id"] ?? "");
    const { status } = req.body as { status: EmergencyStatus };
    const existing = await store.getAssignedEmergencyRequest(orgId, id);
    if (!existing) throw notFound("Emergency request not found for this organization.");

    if (
      (existing.mode === "DEMO" || env.DEMONSTRATION_MODE) &&
      (status === "IN_PROGRESS" || status === "RESOLVED")
    ) {
      throw forbidden(
        "Demonstration emergency requests cannot simulate active responder dispatch or resolution.",
      );
    }

    if (!VALID_EMERGENCY_TRANSITIONS[existing.status].includes(status)) {
      throw badRequest(
        `Cannot transition emergency request from ${existing.status} to ${status}.`,
        "INVALID_STATUS_TRANSITION",
      );
    }

    const updated = await store.updateAssignedEmergencyStatus(orgId, id, status);
    if (!updated) throw notFound("Emergency request not found for this organization.");
    await recordAudit(store, {
      actorId: userId,
      action: "emergency.status.updated",
      entityType: "EmergencyRequest",
      entityId: existing.reference,
      metadata: { organizationId: orgId, from: existing.status, to: status },
    });
    res.json({
      emergencyRequest: {
        ...updated,
        statusLabel: EMERGENCY_STATUS_LABELS[updated.status],
      },
    });
  };

  router.get("/overview", ...orgOnly, overview);
  router.get("/profile", ...orgOnly, getProfile);
  router.patch("/profile", ...orgWrite, validateBody(updateOrgProfileSchema), updateProfile);

  router.get("/services", ...orgOnly, listServices);
  router.post("/services", ...orgWrite, validateBody(orgServiceCreateSchema), createService);
  router.patch(
    "/services/:id",
    ...orgWrite,
    validateParams(idParamSchema),
    validateBody(orgServiceUpdateSchema),
    updateService,
  );
  router.delete("/services/:id", ...orgWrite, validateParams(idParamSchema), deleteService);

  router.get("/referrals", ...orgOnly, listReferrals);
  router.get("/referrals/:id", ...orgOnly, validateParams(idParamSchema), getReferral);
  router.patch(
    "/referrals/:id/status",
    ...orgWrite,
    validateParams(idParamSchema),
    validateBody(updateReferralStatusSchema),
    updateReferralStatus,
  );

  router.get("/emergency-requests", ...orgOnly, listEmergencies);
  router.get("/emergency-requests/:id", ...orgOnly, validateParams(idParamSchema), getEmergency);
  router.patch(
    "/emergency-requests/:id/status",
    ...orgWrite,
    validateParams(idParamSchema),
    validateBody(updateEmergencyStatusSchema),
    updateEmergencyStatus,
  );

  return router;
}
