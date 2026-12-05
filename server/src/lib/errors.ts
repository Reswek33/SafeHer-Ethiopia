export class AppError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
  }
}

export const badRequest = (message = "Invalid request", code = "BAD_REQUEST") =>
  new AppError(400, code, message);

export const unauthorized = (message = "Please sign in to continue.", code = "UNAUTHENTICATED") =>
  new AppError(401, code, message);

export const forbidden = (message = "You do not have permission to do this.", code = "FORBIDDEN") =>
  new AppError(403, code, message);

export const notFound = (message = "Resource not found") =>
  new AppError(404, "NOT_FOUND", message);

export const conflict = (message = "Resource already exists", code = "CONFLICT") =>
  new AppError(409, code, message);
