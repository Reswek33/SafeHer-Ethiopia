import type { PrismaClient } from "@prisma/client";

export type DatabaseStatus = {
  database: "up" | "down";
  migrations: "applied" | "pending" | "unknown";
};

export type DatabaseCheck = () => Promise<DatabaseStatus>;

function errorCode(error: unknown): string | undefined {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === "string" ? code : undefined;
  }
  return undefined;
}

/** Checks that PostgreSQL answers and that migrations have created the tables. */
export function createDatabaseCheck(client: PrismaClient): DatabaseCheck {
  return async () => {
    try {
      await client.$queryRaw`SELECT 1`;
    } catch {
      return { database: "down", migrations: "unknown" };
    }
    try {
      await client.appMeta.count();
      return { database: "up", migrations: "applied" };
    } catch (error) {
      // P2021: the table does not exist, so migrations have not been applied yet.
      return { database: "up", migrations: errorCode(error) === "P2021" ? "pending" : "unknown" };
    }
  };
}
