/**
 * What this file does:
 * Defines the typed application error that routes, middleware, and services share.
 * What calls it:
 * Service functions, middleware guards, and route handlers across src/services and src/lib/middleware.
 * What it calls:
 * The native Error constructor.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Throwing raw strings or generic Error objects, which makes HTTP error mapping inconsistent and hard to review.
 */
export class AppError extends Error {
  statusCode: number;
  code: string;
  details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}
