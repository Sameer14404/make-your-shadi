import "server-only";

import { z } from "zod";

/**
 * Server environment, validated with Zod and cached after the first read.
 *
 * Only what step 1 needs is required. Variables owned by later roadmap steps are
 * optional here and become required in the step that starts using them
 * (see docs/PROJECT_STATUS.md). Values are never echoed in error messages.
 */

const optionalString = z.string().trim().min(1).optional();
const secret = z.string().min(32, "must be at least 32 characters").optional();
const positiveInt = (fallback: number) => z.coerce.number().int().positive().default(fallback);

/** Accepts `a@b.co` or `Display Name <a@b.co>`. */
const fromEmail = z
  .string()
  .trim()
  .refine((value) => {
    const match = /^(?:[^<>]+<([^<>]+)>|([^<>\s]+))$/.exec(value);
    const address = match?.[1] ?? match?.[2];
    return address !== undefined && z.email().safeParse(address.trim()).success;
  }, "must be an email address or `Name <email>`")
  .optional();

export const publicEnvSchema = z.object({
  NEXT_PUBLIC_APP_URL: z.url({ protocol: /^https?$/ }),
});

export const serverEnvSchema = publicEnvSchema.extend({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),

  // Step 2: database
  MONGODB_URI: z
    .string()
    .regex(/^mongodb(\+srv)?:\/\//, "must be a mongodb:// or mongodb+srv:// URI")
    .optional(),
  MONGODB_DB_NAME: optionalString,

  // Step 2: auth (TTL defaults from docs/DECISIONS.md #4)
  SESSION_COOKIE_NAME: z
    .string()
    .regex(/^[A-Za-z0-9_-]+$/, "must be a valid cookie name")
    .default("mmm_session"),
  AUTH_TOKEN_PEPPER: secret,
  SESSION_TTL_DAYS: positiveInt(30),
  PASSWORD_RESET_TTL_MINUTES: positiveInt(60),
  MEMBER_INVITE_TTL_DAYS: positiveInt(7),

  // Steps 9–10: Cloudflare R2
  R2_ACCOUNT_ID: optionalString,
  R2_ACCESS_KEY_ID: optionalString,
  R2_SECRET_ACCESS_KEY: optionalString,
  R2_BUCKET_NAME: optionalString,

  // Steps 2, 4, 6–7: Resend
  RESEND_API_KEY: optionalString,
  RESEND_FROM_EMAIL: fromEmail,

  // Step 8: Google Places
  GOOGLE_PLACES_API_KEY: optionalString,

  // Step 7: Vercel Cron
  CRON_SECRET: secret,
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export class EnvValidationError extends Error {
  readonly issues: { key: string; message: string }[];

  constructor(issues: { key: string; message: string }[]) {
    super(
      `Invalid environment configuration:\n${issues
        .map((issue) => `  - ${issue.key}: ${issue.message}`)
        .join("\n")}\nSee .env.example.`,
    );
    this.name = "EnvValidationError";
    this.issues = issues;
  }
}

/** Treat empty strings (e.g. `KEY=` in .env files) as unset. */
function withoutEmpty(raw: Record<string, string | undefined>) {
  return Object.fromEntries(Object.entries(raw).filter(([, value]) => value !== ""));
}

/** Pure parser, exported for tests. Throws EnvValidationError listing every invalid key. */
export function parseServerEnv(raw: Record<string, string | undefined>): ServerEnv {
  const result = serverEnvSchema.safeParse(withoutEmpty(raw));
  if (!result.success) {
    throw new EnvValidationError(
      result.error.issues.map((issue) => ({
        key: issue.path.join(".") || "(root)",
        // Zod messages describe the rule, not the received value.
        message: issue.message,
      })),
    );
  }
  return result.data;
}

let cached: ServerEnv | undefined;

/** Validated server environment. Fails fast on first call (see src/instrumentation.ts). */
export function getServerEnv(): ServerEnv {
  cached ??= parseServerEnv(process.env);
  return cached;
}

/** For tests only. */
export function resetServerEnvCache() {
  cached = undefined;
}
