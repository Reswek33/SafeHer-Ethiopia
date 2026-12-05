import type { NextFunction, Request, RequestHandler, Response } from "express";
import { env } from "../config/env.js";
import { clearSessionCookie, readCookie, SESSION_COOKIE } from "../lib/cookies.js";
import { AppError } from "../lib/errors.js";
import { safeEqual, sha256Hex } from "../lib/security.js";
import type { Role, AppStore } from "../store/types.js";

const TOUCH_INTERVAL_MS = 60_000;

const unauthenticated = () => new AppError(401, "UNAUTHENTICATED", "Please sign in to continue.");

/** Loads and validates the session from the cookie. Sets req.auth or fails with 401. */
export function createRequireAuth(store: AppStore): RequestHandler {
  const idleMs = env.SESSION_IDLE_MINUTES * 60_000;
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const token = readCookie(req.headers.cookie, SESSION_COOKIE);
    if (!token) {
      next(unauthenticated());
      return;
    }
    const session = await store.findSessionByTokenHash(sha256Hex(token));
    const now = new Date();
    const valid =
      session !== null &&
      session.expiresAt.getTime() > now.getTime() &&
      now.getTime() - session.lastSeenAt.getTime() <= idleMs &&
      session.user.status === "ACTIVE";
    if (!session || !valid) {
      if (session) await store.deleteSession(session.id);
      clearSessionCookie(res);
      next(unauthenticated());
      return;
    }
    if (now.getTime() - session.lastSeenAt.getTime() > TOUCH_INTERVAL_MS) {
      await store.touchSession(session.id, now);
    }
    req.auth = { user: session.user, sessionId: session.id, csrfToken: session.csrfToken };
    next();
  };
}

/**
 * CSRF defence (layer 2): state-changing authenticated requests must send the per-session token
 * in the X-CSRF-Token header. The token is returned by login and /auth/me and kept in memory only.
 */
export const requireCsrf: RequestHandler = (req, _res, next) => {
  if (!req.auth) {
    next(unauthenticated());
    return;
  }
  const sent = req.get("X-CSRF-Token");
  if (!sent || !safeEqual(sent, req.auth.csrfToken)) {
    next(new AppError(403, "CSRF_INVALID", "Security check failed. Please reload the page and try again."));
    return;
  }
  next();
};

/** Role-based authorization. Must run after requireAuth. */
export function requireRole(...roles: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.auth) {
      next(unauthenticated());
      return;
    }
    if (!roles.includes(req.auth.user.role)) {
      next(new AppError(403, "FORBIDDEN", "You do not have permission to do this."));
      return;
    }
    next();
  };
}

export function getAuth(req: Request): NonNullable<Request["auth"]> {
  if (!req.auth) throw unauthenticated();
  return req.auth;
}
