import type { ErrorCode, ErrorDetails } from "./app-error";

/**
 * Response shapes from API_DESIGN §6–§7. Every JSON response is private and
 * uncacheable by default; pass `headers` to override for intentionally public data.
 */

export type PagePagination = { page: number; limit: number; total: number; totalPages: number };
export type CursorPagination = { nextCursor: string | null };

export type DataBody<T> = { data: T };
export type PaginatedBody<T> = { data: T[]; pagination: PagePagination };
export type CursorBody<T> = { data: T[]; pagination: CursorPagination };
export type SuccessBody = { success: true };
export type ErrorBody = {
  error: { code: ErrorCode; message: string; details?: ErrorDetails };
};

const DEFAULT_HEADERS = { "Cache-Control": "no-store" } as const;

function json<T>(body: T, status: number, init?: ResponseInit): Response {
  const headers = new Headers(DEFAULT_HEADERS);
  new Headers(init?.headers).forEach((value, key) => headers.set(key, value));
  return Response.json(body, { ...init, status, headers });
}

/** 200 `{ data }` */
export function ok<T>(data: T, init?: ResponseInit): Response {
  return json<DataBody<T>>({ data }, 200, init);
}

/** 201 `{ data }` */
export function created<T>(data: T, init?: ResponseInit): Response {
  return json<DataBody<T>>({ data }, 201, init);
}

/** Builds page pagination metadata; `totalPages` is 0 when there are no results. */
export function pagePagination(page: number, limit: number, total: number): PagePagination {
  return { page, limit, total, totalPages: limit > 0 ? Math.ceil(total / limit) : 0 };
}

/** 200 `{ data, pagination: { page, limit, total, totalPages } }` */
export function paginated<T>(
  data: T[],
  { page, limit, total }: { page: number; limit: number; total: number },
  init?: ResponseInit,
): Response {
  return json<PaginatedBody<T>>(
    { data, pagination: pagePagination(page, limit, total) },
    200,
    init,
  );
}

/** 200 `{ data, pagination: { nextCursor } }` (photo galleries, API_DESIGN §90) */
export function cursorPage<T>(data: T[], nextCursor: string | null, init?: ResponseInit): Response {
  return json<CursorBody<T>>({ data, pagination: { nextCursor } }, 200, init);
}

/** 200 `{ success: true }` for actions with nothing to return. */
export function success(init?: ResponseInit): Response {
  return json<SuccessBody>({ success: true }, 200, init);
}

/** 204 with no body. */
export function noContent(init?: ResponseInit): Response {
  const headers = new Headers(DEFAULT_HEADERS);
  new Headers(init?.headers).forEach((value, key) => headers.set(key, value));
  return new Response(null, { ...init, status: 204, headers });
}

export function errorBody(code: ErrorCode, message: string, details?: ErrorDetails): ErrorBody {
  return { error: details ? { code, message, details } : { code, message } };
}

/** `{ error: { code, message, details? } }` with the given status. */
export function errorResponse(
  status: number,
  code: ErrorCode,
  message: string,
  details?: ErrorDetails,
  init?: ResponseInit,
): Response {
  return json<ErrorBody>(errorBody(code, message, details), status, init);
}
