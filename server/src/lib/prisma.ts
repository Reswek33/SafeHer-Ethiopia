import { PrismaClient } from "@prisma/client";

const RETRYABLE_READ_OPS = new Set([
  "findUnique",
  "findUniqueOrThrow",
  "findFirst",
  "findFirstOrThrow",
  "findMany",
  "count",
  "aggregate",
  "groupBy",
]);

function isTransientDbError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const code = "code" in error ? (error as { code?: unknown }).code : undefined;
  if (code === "P1001" || code === "P1017" || code === "P2024") return true;
  const message = "message" in error ? String((error as { message?: unknown }).message) : "";
  return /Server has closed the connection|Can't reach database server|ECONNRESET|ETIMEDOUT/i.test(
    message,
  );
}

const basePrisma = new PrismaClient({
  log: ["error", "warn"],
});

/**
 * Automatically retries idempotent read queries once or twice when remote serverless PostgreSQL
 * closes an idle connection socket. Mutations are never auto-retried.
 */
export const prisma = basePrisma.$extends({
  query: {
    $allModels: {
      async $allOperations({ operation, args, query }) {
        if (!RETRYABLE_READ_OPS.has(operation)) {
          return query(args);
        }
        let lastError: unknown;
        for (let attempt = 1; attempt <= 3; attempt += 1) {
          try {
            return await query(args);
          } catch (error) {
            lastError = error;
            if (attempt < 3 && isTransientDbError(error)) {
              await new Promise((resolve) => setTimeout(resolve, 350 * attempt));
              continue;
            }
            throw error;
          }
        }
        throw lastError;
      },
    },
  },
}) as unknown as PrismaClient;
