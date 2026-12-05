import { Router } from "express";
import type { RequestHandler } from "express";
import { env } from "../../config/env.js";
import { encryptSensitive, generateReference } from "../../lib/encryption.js";
import { notFound } from "../../lib/errors.js";
import { randomToken, sha256Hex } from "../../lib/security.js";
import { createRateLimiter } from "../../middleware/rateLimit.js";
import { validateBody, validateParams } from "../../middleware/validate.js";
import type { AppStore } from "../../store/types.js";
import {
  createEmergencySchema,
  EMERGENCY_STATUS_LABELS,
  emergencyReferenceParamsSchema,
  type CreateEmergencyBody,
} from "./schemas.js";

export function createEmergencyRouter(store: AppStore): Router {
  const router = Router();
  const submitLimiter = createRateLimiter({ windowMs: 15 * 60_000, max: 30 });

  const createRequest: RequestHandler = async (req, res) => {
    const input = req.body as CreateEmergencyBody;
    const isDemo = env.DEMONSTRATION_MODE;
    const reference = generateReference(isDemo ? "SOS-DEMO" : "SOS");
    const accessCode = randomToken(18);
    const purgeAfter = new Date(Date.now() + env.EMERGENCY_RETENTION_HOURS * 3_600_000);

    const receipt = await store.createEmergencyRequest({
      reference,
      accessCodeHash: sha256Hex(accessCode),
      mode: isDemo ? "DEMO" : "LIVE",
      category: input.category,
      descriptionEncrypted: encryptSensitive(input.description),
      locationTextEncrypted: encryptSensitive(input.location),
      coordinatesEncrypted:
        input.shareLocation && input.coordinates
          ? encryptSensitive(JSON.stringify(input.coordinates))
          : null,
      shareLocation: input.shareLocation,
      contactMethod: input.contactMethod,
      contactEncrypted: encryptSensitive(input.contact),
      purgeAfter,
      consentTextVersion: input.consentTextVersion,
      language: input.language,
    });

    res.status(201).json({
      reference: receipt.reference,
      submittedAt: receipt.createdAt.toISOString(),
      status: EMERGENCY_STATUS_LABELS[receipt.status],
      statusCode: receipt.status,
      mode: receipt.mode,
      demo: receipt.mode === "DEMO",
      notified: false,
      notice:
        receipt.mode === "DEMO"
          ? "DEMONSTRATION MODE: Nobody is monitoring this request. No responders, police, or organizations have been notified."
          : "Emergency request recorded. No responder dispatch is confirmed until an authorized partner accepts this request.",
    });
  };

  const getReceipt: RequestHandler = async (req, res) => {
    const reference = String(req.params["reference"] ?? "");
    const receipt = await store.getEmergencyReceipt(reference);
    if (!receipt) throw notFound("Emergency request reference not found.");
    res.json({
      reference: receipt.reference,
      submittedAt: receipt.createdAt.toISOString(),
      status: EMERGENCY_STATUS_LABELS[receipt.status],
      statusCode: receipt.status,
      mode: receipt.mode,
      demo: receipt.mode === "DEMO",
      notified: receipt.partnerNotified,
    });
  };

  router.post("/", submitLimiter, validateBody(createEmergencySchema), createRequest);
  router.get("/:reference", validateParams(emergencyReferenceParamsSchema), getReceipt);

  return router;
}
