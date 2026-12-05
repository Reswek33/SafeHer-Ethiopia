import type { AuthContext } from "../modules/auth/types.js";

declare global {
  namespace Express {
    interface Request {
      /** Set by requireAuth for authenticated staff requests. */
      auth?: AuthContext;
    }
  }
}

export {};
