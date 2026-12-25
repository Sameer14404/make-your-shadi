import "server-only";

import { hashToken } from "@/server/auth/tokens";
import { connectToDatabase } from "@/server/db/mongoose";
import { AppError } from "@/server/http/app-error";

import { RateLimitModel } from "./model";

/**
 * MongoDB fixed-window rate limiting (DECISIONS #3, API_DESIGN §99). There is
 * no Redis: each attempt is one atomic upsert-and-increment on `rate_limits`.
 */

export type RateLimitRule = {
  /** Names the limit, e.g. "login:ip". */
  scope: string;
  /** Attempts allowed per window. */
  limit: number;
  windowSeconds: number;
};

/** Auth limits (DECISIONS #19). */
export const AUTH_RATE_LIMITS = {
  signupPerIp: { scope: "signup:ip", limit: 10, windowSeconds: 60 * 60 },
  loginPerIp: { scope: "login:ip", limit: 30, windowSeconds: 15 * 60 },
  loginPerEmail: { scope: "login:email", limit: 10, windowSeconds: 15 * 60 },
} satisfies Record<string, RateLimitRule>;

export type RateLimitResult = { allowed: boolean; count: number; retryAfterSeconds: number };

/** Records one attempt for `subject` and reports whether it is within the limit. */
export async function consumeRateLimit(
  rule: RateLimitRule,
  subject: string,
  now = new Date(),
): Promise<RateLimitResult> {
  await connectToDatabase();
  const windowMs = rule.windowSeconds * 1000;
  const windowStart = Math.floor(now.getTime() / windowMs) * windowMs;
  const expiresAt = new Date(windowStart + windowMs);
  // The subject (an IP or email) is stored only as an HMAC.
  const key = `${rule.scope}:${hashToken(subject)}:${windowStart}`;

  const increment = () =>
    RateLimitModel.findOneAndUpdate(
      { key },
      { $inc: { count: 1 }, $setOnInsert: { expiresAt } },
      { upsert: true, returnDocument: "after", lean: true },
    ).exec();

  let doc;
  try {
    doc = await increment();
  } catch (error) {
    // Two first attempts in the same window can race on the unique key: retry once.
    if ((error as { code?: unknown }).code !== 11000) throw error;
    doc = await increment();
  }

  const count = doc?.count ?? 1;
  return {
    allowed: count <= rule.limit,
    count,
    retryAfterSeconds: Math.max(1, Math.ceil((expiresAt.getTime() - now.getTime()) / 1000)),
  };
}

/** Consumes every rule and throws 429 RATE_LIMITED if any is exceeded. */
export async function enforceRateLimits(
  checks: Array<[rule: RateLimitRule, subject: string]>,
  now = new Date(),
): Promise<void> {
  const results = await Promise.all(
    checks.map(([rule, subject]) => consumeRateLimit(rule, subject, now)),
  );
  const blocked = results.filter((result) => !result.allowed);
  if (blocked.length > 0) {
    const retryAfterSeconds = Math.max(...blocked.map((result) => result.retryAfterSeconds));
    throw new AppError(
      "RATE_LIMITED",
      "Too many attempts. Please wait a few minutes and try again.",
      {
        details: { retryAfterSeconds: String(retryAfterSeconds) },
      },
    );
  }
}

/**
 * Best-effort client IP for rate limiting. On Vercel the platform sets
 * `x-forwarded-for`, so its first entry is the real client. Never logged.
 */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip")?.trim() || "unknown";
}
