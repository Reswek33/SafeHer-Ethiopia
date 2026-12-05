import { Router } from "express";
import type { RequestHandler } from "express";
import { env } from "../../config/env.js";
import { createRateLimiter } from "../../middleware/rateLimit.js";
import { validateBody } from "../../middleware/validate.js";
import type { AppStore } from "../../store/types.js";
import { aiChatSchema, type AiChatBody } from "./schemas.js";
import { createDefaultAiClient, generateAiReply, type AiClient } from "./service.js";

export interface AiRouterOptions {
  store: AppStore;
  aiClient?: AiClient | null;
}

export function createAiRouter(options: AiRouterOptions): Router {
  const router = Router();
  const chatLimiter = createRateLimiter({ windowMs: 60_000, max: 30 });
  const client = options.aiClient !== undefined ? options.aiClient : createDefaultAiClient();

  const chat: RequestHandler = async (req, res) => {
    const body = req.body as AiChatBody;
    // Ground only on approved/public listings; never save or log user conversation contents.
    const services = await options.store
      .listPublicServices({ includeDemo: env.DEMONSTRATION_MODE })
      .catch(() => []);
    const result = await generateAiReply(
      {
        message: body.message,
        language: body.language,
        history: body.history,
      },
      services,
      client,
    );
    res.json(result);
  };

  router.post("/chat", chatLimiter, validateBody(aiChatSchema), chat);
  return router;
}
