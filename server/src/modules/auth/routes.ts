import { Router } from "express";
import type { RequestHandler } from "express";
import { env } from "../../config/env.js";
import { recordAudit } from "../../lib/audit.js";
import { clearSessionCookie, readCookie, setSessionCookie, SESSION_COOKIE } from "../../lib/cookies.js";
import { AppError } from "../../lib/errors.js";
import { hashPassword, verifyPassword } from "../../lib/password.js";
import { randomToken, safeEqual, sha256Hex } from "../../lib/security.js";
import { createRequireAuth, getAuth, requireCsrf } from "../../middleware/auth.js";
import { createRateLimiter } from "../../middleware/rateLimit.js";
import { validateBody } from "../../middleware/validate.js";
import type { AppStore } from "../../store/types.js";
import { changePasswordSchema, loginSchema, type ChangePasswordBody, type LoginBody } from "./schemas.js";
import { toPublicUser } from "./types.js";

const invalidCredentials = () =>
  new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password, or the account is temporarily locked.");

export interface AuthRouterOptions {
  store: AppStore;
  loginRateLimit?: { windowMs: number; max: number };
}

export function createAuthRouter({ store, loginRateLimit }: AuthRouterOptions): Router {
  const router = Router();
  const requireAuth = createRequireAuth(store);
  const limits = loginRateLimit ?? {
    windowMs: env.LOGIN_RATE_LIMIT_WINDOW_MS,
    max: env.LOGIN_RATE_LIMIT_MAX,
  };
  // Failed attempts count towards the limit; successful sign-ins do not.
  const loginLimiter = createRateLimiter({ ...limits, skipSuccessfulRequests: true });
  const passwordLimiter = createRateLimiter({ ...limits, skipSuccessfulRequests: true });

  const login: RequestHandler = async (req, res) => {
    const { email, password } = req.body as LoginBody;
    const now = new Date();
    const user = await store.findUserByEmail(email);
    const locked = user?.lockedUntil != null && user.lockedUntil.getTime() > now.getTime();
    const usable = user !== null && !locked && user.status === "ACTIVE";

    // Always verify against a hash so timing does not reveal whether the account exists.
    const passwordOk = await verifyPassword(usable ? user.passwordHash : null, password);

    if (!user || !usable || !passwordOk) {
      if (user && !locked && user.status === "ACTIVE") {
        await store.registerFailedLogin(user.id, env.MAX_FAILED_LOGINS, env.LOCKOUT_MINUTES * 60_000, now);
      }
      await recordAudit(store, { actorId: user?.id ?? null, action: "auth.login.failed" });
      throw invalidCredentials();
    }

    const token = randomToken(32);
    const csrfToken = randomToken(24);
    const maxAgeMs = env.SESSION_MAX_HOURS * 3_600_000;
    await store.registerSuccessfulLogin(user.id, now);
    await store.createSession({
      userId: user.id,
      tokenHash: sha256Hex(token), // only the hash is stored
      csrfToken,
      expiresAt: new Date(now.getTime() + maxAgeMs),
      now,
    });
    setSessionCookie(res, token, maxAgeMs);
    await recordAudit(store, { actorId: user.id, action: "auth.login.success", entityType: "User", entityId: user.id });
    res.status(200).json({ user: toPublicUser(user), csrfToken });
  };

  const logout: RequestHandler = async (req, res) => {
    const token = readCookie(req.headers.cookie, SESSION_COOKIE);
    if (token) {
      const session = await store.findSessionByTokenHash(sha256Hex(token));
      if (session) {
        const sent = req.get("X-CSRF-Token");
        if (!sent || !safeEqual(sent, session.csrfToken)) {
          throw new AppError(403, "CSRF_INVALID", "Security check failed. Please reload the page and try again.");
        }
        await store.deleteSession(session.id);
        await recordAudit(store, { actorId: session.userId, action: "auth.logout", entityType: "User", entityId: session.userId });
      }
    }
    clearSessionCookie(res);
    res.status(204).end();
  };

  const me: RequestHandler = (req, res) => {
    const auth = getAuth(req);
    res.json({ user: toPublicUser(auth.user), csrfToken: auth.csrfToken });
  };

  const changePassword: RequestHandler = async (req, res) => {
    const auth = getAuth(req);
    const { currentPassword, newPassword } = req.body as ChangePasswordBody;
    const user = await store.findUserById(auth.user.id);
    if (!user) throw new AppError(401, "UNAUTHENTICATED", "Please sign in to continue.");

    const currentOk = await verifyPassword(user.passwordHash, currentPassword);
    if (!currentOk) {
      await recordAudit(store, { actorId: user.id, action: "auth.password.change_failed" });
      throw new AppError(400, "INVALID_CURRENT_PASSWORD", "The current password is not correct.");
    }
    if (newPassword.toLowerCase() === user.email) {
      throw new AppError(400, "WEAK_PASSWORD", "Choose a password that is not your email address.");
    }

    const now = new Date();
    await store.updatePassword(user.id, await hashPassword(newPassword), now);
    // Sign out every other device; keep the session that made this change.
    await store.deleteUserSessions(user.id, auth.sessionId);
    await recordAudit(store, { actorId: user.id, action: "auth.password.changed", entityType: "User", entityId: user.id });
    res.status(200).json({ ok: true });
  };

  router.post("/login", loginLimiter, validateBody(loginSchema), login);
  router.post("/logout", logout);
  router.get("/me", requireAuth, me);
  router.post("/change-password", passwordLimiter, requireAuth, requireCsrf, validateBody(changePasswordSchema), changePassword);

  return router;
}
