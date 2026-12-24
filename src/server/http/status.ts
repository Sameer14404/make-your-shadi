import { type AppError, type StandardErrorCode, isStandardErrorCode } from "./app-error";

/** Default HTTP status per standard code (API_DESIGN §9; see docs/DECISIONS.md). */
export const STATUS_BY_CODE: Record<StandardErrorCode, number> = {
  VALIDATION_ERROR: 400,
  INVALID_TOKEN: 400,
  TOKEN_EXPIRED: 400,
  UPLOAD_ERROR: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  EXTERNAL_SERVICE_ERROR: 503,
  INTERNAL_ERROR: 500,
};

/** Explicit `status` wins; otherwise the code's default; unknown codes are 500. */
export function statusForError(error: Pick<AppError, "code" | "status">): number {
  if (
    error.status !== undefined &&
    Number.isInteger(error.status) &&
    error.status >= 400 &&
    error.status <= 599
  ) {
    return error.status;
  }
  return isStandardErrorCode(error.code) ? STATUS_BY_CODE[error.code] : 500;
}
