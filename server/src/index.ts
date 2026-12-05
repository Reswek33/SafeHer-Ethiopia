import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { createDatabaseCheck } from "./lib/db-health.js";
import { logger } from "./lib/logger.js";
import { prisma } from "./lib/prisma.js";
import { createPrismaStore } from "./store/prismaStore.js";

const store = createPrismaStore(prisma);
const app = createApp({ checkDatabase: createDatabaseCheck(prisma), store });

async function connectWithRetry(): Promise<void> {
  const maxAttempts = 5;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      await prisma.$connect();
      logger.info("Connected to PostgreSQL");
      return;
    } catch (error) {
      if (attempt < maxAttempts) {
        logger.warn({ attempt }, "PostgreSQL connection failed, retrying shortly...");
        await new Promise((resolve) => setTimeout(resolve, 2000));
        continue;
      }
      // Never log the connection string: it contains the database password.
      const code = (error as { code?: string }).code ?? "UNKNOWN";
      logger.fatal(
        { code },
        "Could not connect to PostgreSQL. Is it running? For local development run `npm run db:up`, then check DATABASE_URL in server/.env.",
      );
      process.exit(1);
    }
  }
}

async function main(): Promise<void> {
  await connectWithRetry();

  // Remove expired sign-in sessions now and then hourly.
  const purge = () =>
    store.purgeExpiredSessions(new Date()).catch((err: unknown) => logger.error({ err }, "session purge failed"));
  void purge();
  setInterval(() => void purge(), 3_600_000).unref();

  const server = app.listen(env.PORT, env.HOST, () => {
    logger.info(`SafeHer API listening on http://${env.HOST}:${env.PORT} (${env.NODE_ENV})`);
  });

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info(`${signal} received, shutting down`);
    const force = setTimeout(() => process.exit(1), 10_000);
    force.unref();
    server.close(() => {
      void prisma.$disconnect().finally(() => process.exit(0));
    });
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("unhandledRejection", (reason) => {
    logger.error({ err: reason }, "unhandled promise rejection");
  });
}

// On Vercel serverless, export the Express app directly without binding a port.
if (process.env["VERCEL"] !== "1") {
  void main();
}

export default app;
