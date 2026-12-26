/**
 * Sends JSON (POST by default) to one of our APIs from the browser and turns every outcome into
 * one UI state, so forms handle each case the docs define (API_DESIGN §8).
 * Used by the auth forms, onboarding and wedding details.
 */

export type AuthFailure =
  | { kind: "fields"; fieldErrors: Record<string, string> }
  | { kind: "invalid-credentials"; message: string }
  | { kind: "rate-limited"; message: string }
  | { kind: "conflict"; code: string; message: string }
  | { kind: "not-found"; message: string }
  | { kind: "offline" }
  | { kind: "server"; code?: string };

export type AuthOutcome<T> = { ok: true; data: T } | ({ ok: false } & AuthFailure);

type ErrorBody = { error?: { code?: string; message?: string; details?: Record<string, string> } };

export async function submitAuth<T>(
  path: string,
  body: unknown,
  fetchImpl: typeof fetch = fetch,
  method: "POST" | "PATCH" | "DELETE" = "POST",
): Promise<AuthOutcome<T>> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return { ok: false, kind: "offline" };
  }

  let response: Response;
  try {
    response = await fetchImpl(path, {
      method,
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
      credentials: "same-origin",
    });
  } catch {
    // fetch only rejects when the request never got an answer.
    return { ok: false, kind: "offline" };
  }

  let json: unknown = null;
  try {
    json = await response.json();
  } catch {
    // Non-JSON (e.g. a proxy error page) is treated as a server problem below.
  }

  if (response.ok) {
    const body = json as { data?: T; success?: boolean } | null;
    // `{ success: true }` answers a delete (API_DESIGN §9); there's no data to return.
    if (body?.data === undefined && body?.success === true)
      return { ok: true, data: undefined as T };
    return body?.data === undefined ? { ok: false, kind: "server" } : { ok: true, data: body.data };
  }

  const error = (json as ErrorBody | null)?.error;
  const code = error?.code;
  // Any error that names fields (validation, "already a member", …).
  if (error?.details && Object.keys(error.details).length > 0) {
    return { ok: false, kind: "fields", fieldErrors: error.details };
  }
  if (response.status === 401 && code === "UNAUTHENTICATED") {
    return {
      ok: false,
      kind: "invalid-credentials",
      message: error?.message ?? "Invalid email or password.",
    };
  }
  if (response.status === 404 && code === "NOT_FOUND") {
    return { ok: false, kind: "not-found", message: error?.message ?? "" };
  }
  if (response.status === 409 && code) {
    return { ok: false, kind: "conflict", code, message: error?.message ?? "" };
  }
  if (response.status === 429) {
    return {
      ok: false,
      kind: "rate-limited",
      message: error?.message ?? "Too many attempts. Please wait a few minutes and try again.",
    };
  }
  return code ? { ok: false, kind: "server", code } : { ok: false, kind: "server" };
}
