import "server-only";

import { AppError } from "./app-error";

/**
 * CSRF protection for cookie-authenticated APIs (API_DESIGN §100–§101).
 * State-changing requests must come from this site: the browser's `Origin`
 * header has to match the origin the request was sent to (or the configured
 * app URL). Without an Origin, `Sec-Fetch-Site: same-origin` is accepted.
 * Cross-site forms and scripts cannot forge either header.
 */

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function isSameOriginRequest(request: Request, appUrl?: string): boolean {
  if (SAFE_METHODS.has(request.method.toUpperCase())) return true;

  const origin = request.headers.get("origin");
  if (!origin || origin === "null") {
    return request.headers.get("sec-fetch-site") === "same-origin";
  }

  const allowed = new Set([new URL(request.url).origin]);
  if (appUrl) allowed.add(new URL(appUrl).origin);
  return allowed.has(origin);
}

export function assertSameOrigin(request: Request, appUrl?: string): void {
  if (!isSameOriginRequest(request, appUrl)) {
    throw new AppError("FORBIDDEN", "Cross-site request blocked");
  }
}
