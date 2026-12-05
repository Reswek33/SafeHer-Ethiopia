import { randomUUID } from "node:crypto";
import cors from "cors";
import express from "express";
import helmetImport from "helmet";
import { pinoHttp } from "pino-http";
import { env } from "./config/env.js";
import type { DatabaseCheck } from "./lib/db-health.js";
import type { AiClient } from "./modules/ai/service.js";
import type { AppStore } from "./store/types.js";
import { logger } from "./lib/logger.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import { createRateLimiter } from "./middleware/rateLimit.js";
import { requireTrustedOrigin } from "./middleware/trustedOrigin.js";
import { createApiRouter } from "./routes/index.js";
import { healthRouter } from "./routes/health.js";

// TypeScript 5.9 NodeNext resolves helmet's CJS types as a namespace object while Node ESM
// resolves the callable default export directly; unwrap safely at both compile time and runtime.
const helmet = (
  typeof helmetImport === "function"
    ? helmetImport
    : (helmetImport as unknown as { default: () => express.RequestHandler }).default
) as () => express.RequestHandler;

export interface AppDependencies {
  checkDatabase: DatabaseCheck;
  store: AppStore;
  /** Override the login attempt limit (used by tests). */
  loginRateLimit?: { windowMs: number; max: number };
  /** Override the AI provider client (used by tests). */
  aiClient?: AiClient | null;
}

/** Builds the Express app. Dependencies are injected so tests can run without PostgreSQL. */
export function createApp(deps: AppDependencies): express.Express {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", env.TRUST_PROXY);

  app.use(
    pinoHttp({
      logger,
      genReqId: (_req, res) => {
        const id = randomUUID();
        res.setHeader("X-Request-Id", id);
        return id;
      },
      serializers: {
        // Method and path only: no query string, IP address, headers or body.
        req: (req: { id?: string | number; method?: string; url?: string }) => ({
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        }),
        res: (res: { statusCode?: number }) => ({ statusCode: res.statusCode }),
      },
    }),
  );
  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        // Requests without an Origin header (curl, server-to-server) are not browser CORS requests.
        callback(null, !origin || env.CORS_ORIGINS.includes(origin));
      },
      credentials: true,
      methods: ["GET", "POST", "PATCH", "DELETE"],
      allowedHeaders: ["Content-Type", "X-CSRF-Token"],
      maxAge: 600,
    }),
  );
  app.use(createRateLimiter({ windowMs: env.RATE_LIMIT_WINDOW_MS, max: env.RATE_LIMIT_MAX }));
  // Survivor information must never be cached by browsers or proxies.
  app.use((_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });
  // CSRF layer 1: reject state-changing requests from origins that are not on the allow-list.
  app.use(requireTrustedOrigin(env.CORS_ORIGINS));
  app.use(express.json({ limit: "32kb" }));

  // Root-level probes (/health, /health/ready) for platforms, plus the versioned API.
  app.use(healthRouter(deps.checkDatabase));
  const api = createApiRouter(deps);
  app.use("/api", api);
  app.use("/api/v1", api); // alias kept so existing /api/v1/health checks keep working

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
