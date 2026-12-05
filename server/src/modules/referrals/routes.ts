import { Router } from "express";
import type { RequestHandler } from "express";
import { env } from "../../config/env.js";
import { recordAudit } from "../../lib/audit.js";
import { encryptSensitive, generateReference } from "../../lib/encryption.js";
import { badRequest, notFound } from "../../lib/errors.js";
import { randomToken, sha256Hex } from "../../lib/security.js";
import { createRateLimiter } from "../../middleware/rateLimit.js";
import { validateBody, validateParams } from "../../middleware/validate.js";
import type { AppStore } from "../../store/types.js";
import {
  createReferralSchema,
  referralReferenceParamsSchema,
  type CreateReferralBody,
} from "./schemas.js";

export function createReferralsRouter(store: AppStore): Router {
  const router = Router();
  const submitLimiter = createRateLimiter({ windowMs: 15 * 60_000, max: 30 });

  const createReferral: RequestHandler = async (req, res) => {
    const input = req.body as CreateReferralBody;
    const org = await store.getOrganization(input.organizationId);
    if (!org || org.verification === "SUSPENDED") {
      throw notFound("Support organization not found.");
    }
    if (!org.isFictionalDemo && org.verification !== "VERIFIED") {
      throw badRequest("This organization is not yet verified for public referrals.", "ORG_UNVERIFIED");
    }
    if (org.isFictionalDemo && !env.DEMONSTRATION_MODE) {
      throw notFound("Support organization not found.");
    }
    if (!org.acceptingReferrals) {
      throw badRequest("This organization is not currently accepting referrals.", "NOT_ACCEPTING_REFERRALS");
    }

    const service = input.serviceId
      ? org.services.find((s) => s.id === input.serviceId)
      : org.services.find((s) => s.name === input.serviceName);

    if (!service || !service.available) {
      throw badRequest("Select an available service.", "SERVICE_UNAVAILABLE");
    }

    const prefix = org.isFictionalDemo || env.DEMONSTRATION_MODE ? "DEMO" : "REF";
    const reference = generateReference(prefix);
    const accessCode = randomToken(18);
    const retainUntil = new Date(Date.now() + env.REFERRAL_RETENTION_DAYS * 86_400_000);

    const receipt = await store.createReferral({
      reference,
      accessCodeHash: sha256Hex(accessCode),
      organizationId: org.id,
      serviceId: service.id,
      serviceNameSnapshot: service.name,
      contactMethod: input.contactMethod,
      contactEncrypted: encryptSensitive(input.contact),
      retainUntil,
      consentTextVersion: input.consentTextVersion,
      language: input.language,
    });

    await recordAudit(store, {
      action: "referral.created",
      entityType: "Referral",
      entityId: receipt.reference,
      metadata: { organizationId: org.id, serviceId: service.id, isDemo: receipt.isDemo },
    });

    res.status(201).json({
      id: receipt.reference,
      reference: receipt.reference,
      organizationId: receipt.organizationId,
      organizationName: receipt.organizationName,
      providerId: receipt.organizationId,
      serviceId: receipt.serviceId,
      service: receipt.serviceName,
      status: receipt.status.toLowerCase(),
      statusCode: receipt.status,
      date: receipt.createdAt.toISOString().slice(0, 10),
      createdAt: receipt.createdAt.toISOString(),
      isDemo: receipt.isDemo,
      sharedFields: [
        "reference",
        "organization",
        "selectedService",
        "status",
        ...(input.contact ? ["preferredContact"] : []),
      ],
    });
  };

  const getReferralReceipt: RequestHandler = async (req, res) => {
    const reference = String(req.params["reference"] ?? "");
    const receipt = await store.getReferralReceipt(reference);
    if (!receipt) throw notFound("Referral reference not found.");
    res.json({
      reference: receipt.reference,
      organizationId: receipt.organizationId,
      organizationName: receipt.organizationName,
      serviceId: receipt.serviceId,
      service: receipt.serviceName,
      status: receipt.status.toLowerCase(),
      statusCode: receipt.status,
      date: receipt.createdAt.toISOString().slice(0, 10),
      createdAt: receipt.createdAt.toISOString(),
      isDemo: receipt.isDemo,
    });
  };

  router.post("/", submitLimiter, validateBody(createReferralSchema), createReferral);
  router.get("/:reference", validateParams(referralReferenceParamsSchema), getReferralReceipt);

  return router;
}
