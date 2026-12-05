import { rateLimit } from "express-rate-limit";

/** In-memory per-IP limiter. IP addresses are never written to logs or the database. */
export function createRateLimiter(options: {
  windowMs: number;
  max: number;
  /** When true, only failed responses (status >= 400) count, e.g. for login attempts. */
  skipSuccessfulRequests?: boolean;
}) {
  return rateLimit({
    windowMs: options.windowMs,
    limit: options.max,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    skipSuccessfulRequests: options.skipSuccessfulRequests ?? false,
    message: {
      error: { code: "RATE_LIMITED", message: "Too many requests. Please try again shortly." },
    },
  });
}
