import "server-only";

import { createHmac, randomBytes } from "node:crypto";

import { getServerEnv } from "@/config/env";

/**
 * Secret tokens (sessions now; password reset and member invitations later).
 * Raw tokens come from `crypto.randomBytes` and are only ever given to the
 * browser. The database stores HMAC-SHA-256(token, AUTH_TOKEN_PEPPER), so a
 * leaked database cannot be replayed as cookies (DECISIONS #7).
 */

/** 32 random bytes (256 bits), base64url: 43 URL- and cookie-safe characters. */
export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Hex HMAC-SHA-256 of a raw token with the server pepper. */
export function hashToken(token: string, pepper = getServerEnv().AUTH_TOKEN_PEPPER): string {
  return createHmac("sha256", pepper).update(token, "utf8").digest("hex");
}
