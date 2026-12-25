import "server-only";

import { getServerEnv } from "@/config/env";

/**
 * The session cookie (API_DESIGN §10): HttpOnly, Secure in production,
 * SameSite=Lax, Path=/. It holds only the raw random token; the server looks the
 * session up by the token's HMAC. Built by hand so Route Handlers stay plain
 * `Request -> Response` functions that tests can call directly.
 */

function attributes(maxAgeSeconds: number): string {
  const { NODE_ENV } = getServerEnv();
  return [
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    NODE_ENV === "production" ? "Secure" : null,
    `Max-Age=${maxAgeSeconds}`,
  ]
    .filter(Boolean)
    .join("; ");
}

export function sessionCookieName(): string {
  return getServerEnv().SESSION_COOKIE_NAME;
}

/** `Set-Cookie` value that stores the session token until `expiresAt`. */
export function sessionCookie(token: string, expiresAt: Date, now = new Date()): string {
  const maxAge = Math.max(0, Math.floor((expiresAt.getTime() - now.getTime()) / 1000));
  return `${sessionCookieName()}=${token}; ${attributes(maxAge)}`;
}

/** `Set-Cookie` value that deletes the session cookie. */
export function clearedSessionCookie(): string {
  return `${sessionCookieName()}=; ${attributes(0)}`;
}

/** Reads the raw session token from a request's Cookie header, if any. */
export function readSessionToken(request: Request): string | undefined {
  return parseCookieValue(request.headers.get("cookie"), sessionCookieName());
}

export function parseCookieValue(header: string | null, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    if (part.slice(0, index).trim() === name) {
      const value = part.slice(index + 1).trim();
      return value === "" ? undefined : value;
    }
  }
  return undefined;
}
