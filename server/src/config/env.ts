import "dotenv/config";
import { z } from "zod";

const booleanFlag = (defaultValue: "true" | "false" = "false") =>
  z
    .enum(["true", "false"])
    .default(defaultValue)
    .transform((value) => value === "true");

const origins = z
  .string()
  .default("http://localhost:8081")
  .transform((value) =>
    value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean),
  )
  .refine(
    (list) =>
      list.every((item) => {
        try {
          const url = new URL(item);
          return url.protocol === "http:" || url.protocol === "https:";
        } catch {
          return false;
        }
      }),
    { message: "CORS_ORIGINS must be a comma-separated list of http(s) origins" },
  );

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    HOST: z.string().min(1).default("127.0.0.1"),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    DATABASE_URL: z
      .string()
      .regex(/^postgres(ql)?:\/\//, "DATABASE_URL must be a PostgreSQL connection string"),
    CORS_ORIGINS: origins,
    TRUST_PROXY: booleanFlag("false"),
    LOG_LEVEL: z
      .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
      .default("info"),
    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(60_000),
    RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(120),
    // Authentication
    SESSION_MAX_HOURS: z.coerce.number().int().min(1).max(168).default(12),
    SESSION_IDLE_MINUTES: z.coerce.number().int().min(1).max(1440).default(60),
    LOGIN_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(15 * 60_000),
    LOGIN_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(10),
    MAX_FAILED_LOGINS: z.coerce.number().int().min(1).max(20).default(5),
    LOCKOUT_MINUTES: z.coerce.number().int().min(1).max(1440).default(15),
    // Privacy & data retention
    ENCRYPTION_KEY: z.string().trim().optional().default(""),
    REPORT_RETENTION_DAYS: z.coerce.number().int().min(1).max(3650).default(90),
    EMERGENCY_RETENTION_HOURS: z.coerce.number().int().min(1).max(720).default(24),
    REFERRAL_RETENTION_DAYS: z.coerce.number().int().min(1).max(3650).default(90),
    // Emergency mode (must stay true until a real responder partner is integrated)
    DEMONSTRATION_MODE: booleanFlag("true"),
    // Optional AI assistant provider (server-only)
    GEMINI_API_KEY: z.string().trim().optional().default(""),
    GEMINI_MODEL: z.string().trim().optional().default("gemini-3.5-flash-lite"),
    AI_API_KEY: z.string().trim().optional().default(""),
    AI_API_URL: z
      .string()
      .trim()
      .optional()
      .default("https://api.openai.com/v1/chat/completions"),
    AI_MODEL: z.string().trim().optional().default("gpt-4o-mini"),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === "production" && data.ENCRYPTION_KEY.length < 32) {
      ctx.addIssue({
        code: "custom",
        path: ["ENCRYPTION_KEY"],
        message: "ENCRYPTION_KEY must be at least 32 characters in production",
      });
    }
  });

export type Env = z.infer<typeof envSchema>;

/** Validates configuration. Error messages list variable names only, never their values. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `  - ${issue.path.map(String).join(".") || "env"}: ${issue.message}`)
      .join("\n");
    throw new Error(`Invalid server configuration:\n${problems}`);
  }
  return result.data;
}

function loadEnv(): Env {
  try {
    return parseEnv(process.env);
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Invalid server configuration");
    console.error("Copy server/.env.example to server/.env and adjust the values.");
    process.exit(1);
  }
}

export const env: Env = loadEnv();
