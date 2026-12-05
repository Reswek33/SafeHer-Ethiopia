import type { RequestHandler } from "express";
import { AppError } from "../lib/errors.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Cross-site request forgery defence (layer 1): browsers send an Origin header on state-changing
 * requests. Reject any whose origin is not on the configured allow-list.
 */
export function requireTrustedOrigin(allowedOrigins: string[]): RequestHandler {
  return (req, _res, next) => {
    if (SAFE_METHODS.has(req.method)) {
      next();
      return;
    }
    const origin = req.get("Origin");
    if (origin !== undefined && !allowedOrigins.includes(origin)) {
      next(new AppError(403, "ORIGIN_NOT_ALLOWED", "This request origin is not allowed."));
      return;
    }
    next();
  };
}
