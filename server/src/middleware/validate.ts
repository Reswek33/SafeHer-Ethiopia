import type { RequestHandler } from "express";
import type { ZodType } from "zod";

/**
 * Request validation. Parsed (and normalized) data replaces the raw input, so handlers only ever
 * see validated values. Validation errors are turned into 400 responses by the error handler and
 * never echo the submitted values.
 */
export function validateBody<T extends ZodType>(schema: T): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      next(result.error);
      return;
    }
    req.body = result.data;
    next();
  };
}

export function validateParams<T extends ZodType>(schema: T): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.params);
    if (!result.success) {
      next(result.error);
      return;
    }
    req.params = result.data as typeof req.params;
    next();
  };
}

/** Express 5 query objects are read-only, so validated queries are placed on res.locals.query. */
export function validateQuery<T extends ZodType>(schema: T): RequestHandler {
  return (req, res, next) => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      next(result.error);
      return;
    }
    res.locals["query"] = result.data;
    next();
  };
}
