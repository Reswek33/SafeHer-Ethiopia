import { pino } from "pino";
import { env } from "../config/env.js";

/**
 * Privacy-first logger. Request bodies, query strings, IP addresses, cookies and
 * authorization headers are never logged. Redaction is an extra safety net in case
 * a sensitive field is ever passed to the logger by mistake.
 */
export const logger = pino({
  level: env.LOG_LEVEL,
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      'res.headers["set-cookie"]',
      "*.password",
      "*.currentPassword",
      "*.newPassword",
      "*.passwordHash",
      "*.accessCode",
      "*.accessCodeHash",
      "*.token",
      "*.csrfToken",
      "*.contact",
      "*.contactInfo",
      "*.description",
      "*.location",
      "*.coordinates",
      "*.message",
      "*.history",
      "*.email",
    ],
    censor: "[redacted]",
  },
  ...(env.NODE_ENV === "development"
    ? { transport: { target: "pino-pretty", options: { colorize: true, translateTime: "HH:MM:ss" } } }
    : {}),
});
