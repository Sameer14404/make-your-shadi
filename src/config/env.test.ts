import { describe, expect, it } from "vitest";

import { EnvValidationError, parseServerEnv } from "./env";

const minimal = {
  NEXT_PUBLIC_APP_URL: "http://localhost:3000",
  MONGODB_URI: "mongodb://127.0.0.1:27017",
  MONGODB_DB_NAME: "mmm-test",
  AUTH_TOKEN_PEPPER: "p".repeat(32),
};

function errorFor(raw: Record<string, string | undefined>): EnvValidationError {
  try {
    parseServerEnv(raw);
  } catch (error) {
    if (error instanceof EnvValidationError) return error;
    throw error;
  }
  throw new Error("expected validation to fail");
}

describe("parseServerEnv", () => {
  it("accepts the minimal environment and applies defaults", () => {
    const env = parseServerEnv(minimal);
    expect(env.NEXT_PUBLIC_APP_URL).toBe("http://localhost:3000");
    expect(env.NODE_ENV).toBe("development");
    expect(env.SESSION_COOKIE_NAME).toBe("mmm_session");
    expect(env.SESSION_TTL_DAYS).toBe(30);
    expect(env.PASSWORD_RESET_TTL_MINUTES).toBe(60);
    expect(env.MEMBER_INVITE_TTL_DAYS).toBe(7);
    expect(env.RESEND_API_KEY).toBeUndefined();
  });

  it("requires the app URL, the database and the auth pepper (step 2)", () => {
    expect(errorFor({}).issues.map((issue) => issue.key)).toEqual(
      expect.arrayContaining([
        "NEXT_PUBLIC_APP_URL",
        "MONGODB_URI",
        "MONGODB_DB_NAME",
        "AUTH_TOKEN_PEPPER",
      ]),
    );
  });

  it("rejects a non-http(s) app URL", () => {
    expect(errorFor({ ...minimal, NEXT_PUBLIC_APP_URL: "ftp://example.com" }).issues[0].key).toBe(
      "NEXT_PUBLIC_APP_URL",
    );
    expect(() => parseServerEnv({ ...minimal, NEXT_PUBLIC_APP_URL: "not a url" })).toThrow(
      EnvValidationError,
    );
  });

  it("treats empty strings as unset", () => {
    const env = parseServerEnv({ ...minimal, RESEND_API_KEY: "", SESSION_TTL_DAYS: "" });
    expect(env.RESEND_API_KEY).toBeUndefined();
    expect(env.SESSION_TTL_DAYS).toBe(30);
    expect(errorFor({ ...minimal, AUTH_TOKEN_PEPPER: "" }).issues[0].key).toBe("AUTH_TOKEN_PEPPER");
  });

  it("coerces numeric TTLs and rejects invalid ones", () => {
    expect(parseServerEnv({ ...minimal, SESSION_TTL_DAYS: "14" }).SESSION_TTL_DAYS).toBe(14);
    expect(errorFor({ ...minimal, SESSION_TTL_DAYS: "abc" }).issues[0].key).toBe(
      "SESSION_TTL_DAYS",
    );
    expect(errorFor({ ...minimal, PASSWORD_RESET_TTL_MINUTES: "0" }).issues[0].key).toBe(
      "PASSWORD_RESET_TTL_MINUTES",
    );
    expect(errorFor({ ...minimal, MEMBER_INVITE_TTL_DAYS: "1.5" }).issues[0].key).toBe(
      "MEMBER_INVITE_TTL_DAYS",
    );
  });

  it("validates values when present", () => {
    const keys = errorFor({
      ...minimal,
      MONGODB_URI: "postgres://nope",
      AUTH_TOKEN_PEPPER: "too-short",
      CRON_SECRET: "short",
      RESEND_FROM_EMAIL: "not-an-email",
      SESSION_COOKIE_NAME: "bad name;",
    }).issues.map((issue) => issue.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "MONGODB_URI",
        "AUTH_TOKEN_PEPPER",
        "CRON_SECRET",
        "RESEND_FROM_EMAIL",
        "SESSION_COOKIE_NAME",
      ]),
    );
  });

  it("accepts a complete, valid environment", () => {
    const env = parseServerEnv({
      ...minimal,
      NODE_ENV: "production",
      MONGODB_URI: "mongodb+srv://user:pass@cluster.example.net/",
      MONGODB_DB_NAME: "mmm",
      AUTH_TOKEN_PEPPER: "x".repeat(48),
      R2_ACCOUNT_ID: "acc",
      R2_ACCESS_KEY_ID: "key",
      R2_SECRET_ACCESS_KEY: "secret",
      R2_BUCKET_NAME: "bucket",
      RESEND_API_KEY: "re_123",
      RESEND_FROM_EMAIL: "Make My Marriage <no-reply@example.com>",
      GOOGLE_PLACES_API_KEY: "g",
      CRON_SECRET: "c".repeat(32),
    });
    expect(env.NODE_ENV).toBe("production");
    expect(env.RESEND_FROM_EMAIL).toBe("Make My Marriage <no-reply@example.com>");
  });

  it("never includes secret values in the error message", () => {
    const secret = "super-secret-value";
    const error = errorFor({ ...minimal, AUTH_TOKEN_PEPPER: secret, MONGODB_URI: secret });
    expect(error.message).not.toContain(secret);
    expect(error.message).toContain("AUTH_TOKEN_PEPPER");
    expect(error.message).toContain("MONGODB_URI");
  });
});
