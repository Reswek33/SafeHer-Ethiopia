import { randomBytes } from "node:crypto";
import { Router } from "express";
import type { RequestHandler } from "express";
import { env } from "../../config/env.js";
import { recordAudit } from "../../lib/audit.js";
import { badRequest, notFound } from "../../lib/errors.js";
import { hashPassword } from "../../lib/password.js";
import { createRequireAuth, getAuth, requireCsrf, requireRole } from "../../middleware/auth.js";
import { validateBody, validateParams } from "../../middleware/validate.js";
import type { AppStore, PublicServiceItem, ServiceCategory, Verification } from "../../store/types.js";
import { EMERGENCY_STATUS_LABELS } from "../emergency/schemas.js";
import { CATEGORY_METADATA } from "../services/schemas.js";
import {
  adminAssignEmergencySchema,
  adminCreateOrgSchema,
  adminCreateServiceSchema,
  adminUpdateOrgSchema,
  adminUpdateServiceSchema,
  idParamSchema,
} from "./schemas.js";

function makeSlug(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  const suffix = randomBytes(2).toString("hex");
  return `${base || "org"}-${suffix}`;
}

function formatAdminService(item: PublicServiceItem) {
  const meta = CATEGORY_METADATA[item.category];
  return {
    id: item.id,
    organizationId: item.organizationId,
    organizationName: item.organizationName,
    name: item.name,
    category: meta.label,
    categoryEnum: meta.enum,
    categoryKey: meta.key,
    location: item.location,
    openingHours: item.openingHours,
    available: item.available,
    verificationStatus: item.verificationStatus,
    isFictionalDemo: item.isFictionalDemo,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

/**
 * Administrator routes mounted at /api/admin.
 * Strictly prohibits exposing confidential report contents, emergency request contents, or survivor PII.
 */
export function createAdminRouter(store: AppStore): Router {
  const router = Router();
  const requireAuth = createRequireAuth(store);
  const adminRead = [requireAuth, requireRole("ADMIN")] as const;
  const adminWrite = [requireAuth, requireCsrf, requireRole("ADMIN")] as const;

  const overview: RequestHandler = async (_req, res) => {
    const data = await store.getAdminOverview();
    res.json({ overview: data });
  };

  const listOrganizations: RequestHandler = async (_req, res) => {
    res.json({ organizations: await store.listOrganizationAccounts() });
  };

  const createOrganization: RequestHandler = async (req, res) => {
    const { user } = getAuth(req);
    const body = req.body as {
      slug?: string;
      name: string;
      category: ServiceCategory;
      location: string;
      description: string;
      hours: string;
      contact: string;
      verification: Verification;
      acceptingReferrals: boolean;
      isFictionalDemo: boolean;
      account?: { email: string; displayName?: string; password: string };
    };

    const slug = body.slug ?? makeSlug(body.name);
    const account = body.account
      ? {
          email: body.account.email,
          displayName: body.account.displayName ?? `${body.name} account`,
          passwordHash: await hashPassword(body.account.password),
        }
      : undefined;

    const created = await store.createOrganizationWithOptionalAccount({
      slug,
      name: body.name,
      category: body.category,
      location: body.location,
      description: body.description,
      hours: body.hours,
      contact: body.contact,
      verification: body.verification,
      acceptingReferrals: body.acceptingReferrals,
      isFictionalDemo: body.isFictionalDemo,
      ...(account ? { account } : {}),
    });

    await recordAudit(store, {
      actorId: user.id,
      action: "admin.organization.created",
      entityType: "Organization",
      entityId: created.id,
      metadata: { verification: created.verification, withAccount: Boolean(account) },
    });

    res.status(201).json({ organization: created });
  };

  const updateOrganization: RequestHandler = async (req, res) => {
    const { user } = getAuth(req);
    const id = String(req.params["id"] ?? "");
    const body = req.body as Partial<{
      name: string;
      category: ServiceCategory;
      location: string;
      description: string;
      hours: string;
      contact: string;
      verification: Verification;
      acceptingReferrals: boolean;
      isFictionalDemo: boolean;
    }>;

    const updated = await store.updateOrganizationAdmin(id, body);
    if (!updated) throw notFound("Organization not found.");

    await recordAudit(store, {
      actorId: user.id,
      action: "admin.organization.updated",
      entityType: "Organization",
      entityId: id,
      ...(body.verification ? { metadata: { verification: body.verification } } : {}),
    });

    res.json({ organization: updated });
  };

  const approveOrganization: RequestHandler = async (req, res) => {
    const { user } = getAuth(req);
    const id = String(req.params["id"] ?? "");
    const updated = await store.updateOrganizationAdmin(id, {
      verification: "VERIFIED",
      acceptingReferrals: true,
    });
    if (!updated) throw notFound("Organization not found.");
    await recordAudit(store, {
      actorId: user.id,
      action: "admin.organization.approved",
      entityType: "Organization",
      entityId: id,
    });
    res.json({ organization: updated });
  };

  const suspendOrganization: RequestHandler = async (req, res) => {
    const { user } = getAuth(req);
    const id = String(req.params["id"] ?? "");
    const updated = await store.updateOrganizationAdmin(id, {
      verification: "SUSPENDED",
      acceptingReferrals: false,
    });
    if (!updated) throw notFound("Organization not found.");
    await recordAudit(store, {
      actorId: user.id,
      action: "admin.organization.suspended",
      entityType: "Organization",
      entityId: id,
    });
    res.json({ organization: updated });
  };

  const listServices: RequestHandler = async (_req, res) => {
    const services = await store.listAdminServices();
    res.json({ services: services.map(formatAdminService) });
  };

  const createService: RequestHandler = async (req, res) => {
    const { user } = getAuth(req);
    const body = req.body as {
      organizationId: string;
      name: string;
      category: ServiceCategory;
      available: boolean;
    };
    const service = await store.createAdminService(body);
    await recordAudit(store, {
      actorId: user.id,
      action: "admin.service.created",
      entityType: "SupportService",
      entityId: service.id,
      metadata: { organizationId: service.organizationId },
    });
    res.status(201).json({ service: formatAdminService(service) });
  };

  const updateService: RequestHandler = async (req, res) => {
    const { user } = getAuth(req);
    const id = String(req.params["id"] ?? "");
    const body = req.body as Partial<{
      name: string;
      category: ServiceCategory;
      available: boolean;
    }>;
    const updated = await store.updateAdminService(id, body);
    if (!updated) throw notFound("Support service not found.");
    await recordAudit(store, {
      actorId: user.id,
      action: "admin.service.updated",
      entityType: "SupportService",
      entityId: id,
    });
    res.json({ service: formatAdminService(updated) });
  };

  const deleteService: RequestHandler = async (req, res) => {
    const { user } = getAuth(req);
    const id = String(req.params["id"] ?? "");
    const deleted = await store.deleteAdminService(id);
    if (!deleted) throw notFound("Support service not found.");
    await recordAudit(store, {
      actorId: user.id,
      action: "admin.service.deleted",
      entityType: "SupportService",
      entityId: id,
    });
    res.status(204).end();
  };

  const listEmergencyTriage: RequestHandler = async (req, res) => {
    const rawLimit = Number(req.query["limit"] ?? 50);
    const limit = Number.isFinite(rawLimit) ? rawLimit : 50;
    const items = await store.listAdminEmergencyTriage(limit);
    res.json({
      items: items.map((item) => ({
        ...item,
        statusLabel: EMERGENCY_STATUS_LABELS[item.status],
      })),
    });
  };

  const assignEmergency: RequestHandler = async (req, res) => {
    const { user } = getAuth(req);
    const id = String(req.params["id"] ?? "");
    const { organizationId } = req.body as { organizationId: string };
    const org = await store.getOrganization(organizationId);
    if (!org || org.verification === "SUSPENDED") {
      throw notFound("Active target organization not found.");
    }
    if (!env.DEMONSTRATION_MODE && org.verification !== "VERIFIED") {
      throw badRequest("Only verified organizations can be assigned emergency requests.", "ORG_UNVERIFIED");
    }
    const updated = await store.assignEmergencyToOrganization(id, organizationId);
    if (!updated) throw notFound("Emergency request not found.");
    await recordAudit(store, {
      actorId: user.id,
      action: "admin.emergency.assigned",
      entityType: "EmergencyRequest",
      entityId: updated.reference,
      metadata: { organizationId, mode: updated.mode },
    });
    res.json({
      item: {
        ...updated,
        statusLabel: EMERGENCY_STATUS_LABELS[updated.status],
      },
    });
  };

  const listAuditLogs: RequestHandler = async (req, res) => {
    const rawLimit = Number(req.query["limit"] ?? 50);
    const limit = Number.isFinite(rawLimit) ? rawLimit : 50;
    const logs = await store.listAuditLogs(limit);
    res.json({ logs });
  };

  router.get("/overview", ...adminRead, overview);
  router.get("/organizations", ...adminRead, listOrganizations);
  router.post("/organizations", ...adminWrite, validateBody(adminCreateOrgSchema), createOrganization);
  router.patch(
    "/organizations/:id",
    ...adminWrite,
    validateParams(idParamSchema),
    validateBody(adminUpdateOrgSchema),
    updateOrganization,
  );
  router.post("/organizations/:id/approve", ...adminWrite, validateParams(idParamSchema), approveOrganization);
  router.patch("/organizations/:id/approve", ...adminWrite, validateParams(idParamSchema), approveOrganization);
  router.post("/organizations/:id/suspend", ...adminWrite, validateParams(idParamSchema), suspendOrganization);
  router.patch("/organizations/:id/suspend", ...adminWrite, validateParams(idParamSchema), suspendOrganization);

  router.get("/services", ...adminRead, listServices);
  router.post("/services", ...adminWrite, validateBody(adminCreateServiceSchema), createService);
  router.patch(
    "/services/:id",
    ...adminWrite,
    validateParams(idParamSchema),
    validateBody(adminUpdateServiceSchema),
    updateService,
  );
  router.delete("/services/:id", ...adminWrite, validateParams(idParamSchema), deleteService);

  router.get("/emergency-triage", ...adminRead, listEmergencyTriage);
  router.post(
    "/emergency-triage/:id/assign",
    ...adminWrite,
    validateParams(idParamSchema),
    validateBody(adminAssignEmergencySchema),
    assignEmergency,
  );
  router.get("/audit-logs", ...adminRead, listAuditLogs);

  return router;
}
