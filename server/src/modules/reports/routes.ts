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
  createReportSchema,
  reportReferenceParamsSchema,
  type CreateReportBody,
} from "./schemas.js";

export function createReportsRouter(store: AppStore): Router {
  const router = Router();
  const submitLimiter = createRateLimiter({ windowMs: 15 * 60_000, max: 30 });

  const createReport: RequestHandler = async (req, res) => {
    const input = req.body as CreateReportBody;
    const prefix = env.DEMONSTRATION_MODE ? "RPT-DEMO" : "RPT";
    const reference = generateReference(prefix);
    const accessCode = randomToken(18);
    const retainUntil = new Date(Date.now() + env.REPORT_RETENTION_DAYS * 86_400_000);

    // Confidential reports never create referrals or notify police/organizations.
    const receipt = await store.createReport({
      reference,
      accessCodeHash: sha256Hex(accessCode),
      category: input.category,
      descriptionEncrypted: encryptSensitive(input.description),
      occurredOn: input.occurredOn,
      locationEncrypted: encryptSensitive(input.location),
      immediateDanger: input.immediateDanger,
      needs: input.needs,
      isAnonymous: input.isAnonymous,
      contactEncrypted: input.isAnonymous ? null : encryptSensitive(input.contact),
      contactAllowed: input.contactAllowed,
      retainUntil,
      consentTextVersion: input.consentTextVersion,
      language: input.language,
    });

    res.status(201).json({
      reference: receipt.reference,
      status: receipt.status,
      submittedAt: receipt.createdAt.toISOString(),
      isDemo: env.DEMONSTRATION_MODE,
      consentRecorded: true,
      automaticallyShared: false,
      notice: env.DEMONSTRATION_MODE
        ? "Demonstration report recorded with explicit consent. No police or support organizations have been notified, and no referral was created."
        : "Your confidential report has been recorded. No police or support organizations have been notified.",
    });
  };

  // Public receipt check: returns non-sensitive metadata only (never descriptions, locations, or contacts).
  const getReportReceipt: RequestHandler = async (req, res) => {
    const reference = String(req.params["reference"] ?? "");
    const receipt = await store.getReportReceipt(reference);
    if (!receipt) throw notFound("Report reference not found.");
    res.json({
      reference: receipt.reference,
      status: receipt.status,
      submittedAt: receipt.createdAt.toISOString(),
      isDemo: receipt.reference.startsWith("RPT-DEMO-"),
      automaticallyShared: false,
    });
  };

  router.post("/", submitLimiter, validateBody(createReportSchema), createReport);
  router.get("/:reference", validateParams(reportReferenceParamsSchema), getReportReceipt);

  return router;
}
