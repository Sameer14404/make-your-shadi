/**
 * Application errors (API_DESIGN §7–§9). Services throw AppError; the route
 * wrapper in ./handler.ts turns it into the standard error response.
 */

/** Standard codes from API_DESIGN §8. */
export const ERROR_CODES = [
  "VALIDATION_ERROR",
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "NOT_FOUND",
  "CONFLICT",
  "INVALID_TOKEN",
  "TOKEN_EXPIRED",
  "RATE_LIMITED",
  "UPLOAD_ERROR",
  "EXTERNAL_SERVICE_ERROR",
  "INTERNAL_ERROR",
] as const;

export type StandardErrorCode = (typeof ERROR_CODES)[number];

/**
 * Business-specific codes (e.g. EMAIL_ALREADY_EXISTS, LAST_ADMIN) are allowed as
 * plain strings. They must pass an explicit `status` unless 500 is intended.
 */
export type ErrorCode = StandardErrorCode | (string & {});

/** Field-level details, e.g. `{ email: "Invalid email address" }`. */
export type ErrorDetails = Record<string, string>;

export type AppErrorOptions = {
  details?: ErrorDetails;
  /** Overrides the default status for the code. */
  status?: number;
  cause?: unknown;
};

const DEFAULT_MESSAGES: Record<StandardErrorCode, string> = {
  VALIDATION_ERROR: "Invalid request data",
  UNAUTHENTICATED: "Please sign in to continue",
  FORBIDDEN: "You do not have permission to do this",
  NOT_FOUND: "Not found",
  CONFLICT: "This conflicts with the current state. Please refresh and try again",
  INVALID_TOKEN: "This link is invalid",
  TOKEN_EXPIRED: "This link has expired",
  RATE_LIMITED: "Too many requests. Please wait and try again",
  UPLOAD_ERROR: "The upload could not be processed",
  EXTERNAL_SERVICE_ERROR: "A connected service is temporarily unavailable",
  INTERNAL_ERROR: "Something went wrong. Please try again",
};

export function isStandardErrorCode(code: string): code is StandardErrorCode {
  return (ERROR_CODES as readonly string[]).includes(code);
}

export function defaultMessageFor(code: ErrorCode): string {
  return isStandardErrorCode(code) ? DEFAULT_MESSAGES[code] : DEFAULT_MESSAGES.INTERNAL_ERROR;
}

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly details?: ErrorDetails;
  readonly status?: number;

  constructor(code: ErrorCode, message?: string, options: AppErrorOptions = {}) {
    super(message ?? defaultMessageFor(code), { cause: options.cause });
    this.name = "AppError";
    this.code = code;
    this.details = options.details;
    this.status = options.status;
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}
