import { Router } from "express";
import type { DatabaseCheck } from "../lib/db-health.js";

export function healthRouter(checkDatabase: DatabaseCheck): Router {
  const router = Router();

  // Liveness: the process is running. Does not touch the database.
  router.get("/health", (_req, res) => {
    res.json({
      status: "ok",
      service: "safeher-api",
      uptimeSeconds: Math.round(process.uptime()),
    });
  });

  // Readiness: PostgreSQL answers and migrations are applied.
  router.get("/health/ready", async (_req, res) => {
    const result = await checkDatabase();
    const ready = result.database === "up" && result.migrations === "applied";
    res.status(ready ? 200 : 503).json({
      status: ready ? "ready" : "unavailable",
      database: result.database,
      migrations: result.migrations,
    });
  });

  return router;
}
