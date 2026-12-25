import "server-only";

import { type ZodType, z } from "zod";

import { logger as defaultLogger, type Logger } from "@/server/logging/logger";

import { AppError, type ErrorDetails, defaultMessageFor, isAppError } from "./app-error";
import { errorResponse } from "./responses";
import { assertSameOrigin } from "./same-origin";
import { statusForError } from "./status";

/**
 * Wraps a Route Handler so every failure becomes the standard error response
 * (API_DESIGN §7–§9). Unknown errors return a generic 500. Their details go to
 * the redacting logger and never into the response body, so no stack traces leak.
 * State-changing methods must come from this site (CSRF, API_DESIGN §100).
 *
 *   export const GET = route(async (request, ctx) => ok(await service.get(...)));
 */

/** Shared JSON body limit (API_DESIGN §39). */
export const MAX_JSON_BODY_BYTES = 8 * 1024;

type Handler<Ctx> = (request: Request, context: Ctx) => Promise<Response> | Response;

export type RouteOptions = {
  logger?: Logger;
  /**
   * Skip the same-origin check for a mutating endpoint that is called by a
   * server, not a browser (e.g. a cron trigger with its own secret). Never set
   * it for cookie-authenticated endpoints.
   */
  allowCrossOrigin?: boolean;
};

export function route<Ctx = unknown>(
  handler: Handler<Ctx>,
  options: RouteOptions = {},
): (request: Request, context: Ctx) => Promise<Response> {
  const log = options.logger ?? defaultLogger;
  return async (request, context) => {
    try {
      if (!options.allowCrossOrigin) assertSameOrigin(request, process.env.NEXT_PUBLIC_APP_URL);
      return await handler(request, context);
    } catch (error) {
      return toErrorResponse(error, request, log);
    }
  };
}

/** Converts any thrown value into the standard error response. Exported for tests. */
export function toErrorResponse(
  error: unknown,
  request?: Request,
  log: Logger = defaultLogger,
): Response {
  const appError = normalizeError(error);
  const status = statusForError(appError);
  const route = request ? { method: request.method, path: new URL(request.url).pathname } : {};

  if (status >= 500) {
    log.error("Request failed", { ...route, status, errorCode: appError.code, error });
    // Never expose internal messages for 5xx errors.
    return errorResponse(status, appError.code, defaultMessageFor(appError.code));
  }
  return errorResponse(status, appError.code, appError.message, appError.details);
}

function normalizeError(error: unknown): AppError {
  if (isAppError(error)) return error;
  if (error instanceof z.ZodError) return validationError(error);
  return new AppError("INTERNAL_ERROR", undefined, { cause: error });
}

/** Maps Zod issues to `{ "field.path": "message" }` (first message per field). */
export function zodDetails(error: z.ZodError): ErrorDetails {
  const details: ErrorDetails = {};
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.join(".") : "_root";
    details[key] ??= issue.message;
  }
  return details;
}

export function validationError(error: z.ZodError): AppError {
  return new AppError("VALIDATION_ERROR", "Invalid request data", { details: zodDetails(error) });
}

function parseWith<T>(schema: ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw validationError(result.error);
  return result.data;
}

/** Reads and validates a JSON body, enforcing the content type and size limit. */
export async function parseJson<T>(
  request: Request,
  schema: ZodType<T>,
  { maxBytes = MAX_JSON_BODY_BYTES }: { maxBytes?: number } = {},
): Promise<T> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!/^application\/json\b/i.test(contentType)) {
    throw new AppError("VALIDATION_ERROR", "Request body must be JSON", {
      details: { _root: "Expected Content-Type: application/json" },
    });
  }
  const declaredLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) throw bodyTooLarge();

  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > maxBytes) throw bodyTooLarge();

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new AppError("VALIDATION_ERROR", "Request body is not valid JSON", {
      details: { _root: "Malformed JSON" },
    });
  }
  return parseWith(schema, body);
}

function bodyTooLarge() {
  return new AppError("VALIDATION_ERROR", "Request body is too large", {
    details: { _root: "Request body is too large" },
  });
}

/** Validates query parameters. Repeated keys become arrays. */
export function parseQuery<T>(source: Request | URL | URLSearchParams, schema: ZodType<T>): T {
  const params =
    source instanceof URLSearchParams
      ? source
      : source instanceof URL
        ? source.searchParams
        : new URL(source.url).searchParams;
  const query: Record<string, string | string[]> = {};
  for (const key of new Set(params.keys())) {
    const values = params.getAll(key);
    query[key] = values.length > 1 ? values : values[0];
  }
  return parseWith(schema, query);
}

/** Validates (awaited) dynamic route params. */
export async function parseParams<T>(
  params: Promise<Record<string, string | string[]>> | Record<string, string | string[]>,
  schema: ZodType<T>,
): Promise<T> {
  return parseWith(schema, await params);
}
