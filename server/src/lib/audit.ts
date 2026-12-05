import type { AppStore, AuditEntry } from "../store/types.js";
import { logger } from "./logger.js";

/** Writes an audit entry. A failing audit write never breaks the user's request. */
export async function recordAudit(store: AppStore, entry: AuditEntry): Promise<void> {
  try {
    await store.writeAudit(entry);
  } catch (error) {
    logger.error({ err: error, action: entry.action }, "audit write failed");
  }
}
