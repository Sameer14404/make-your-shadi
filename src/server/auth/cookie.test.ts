import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { resetServerEnvCache } from "@/config/env";
import { TEST_ENV } from "../../../tests/helpers/test-database";

import { clearedSessionCookie, parseCookieValue, readSessionToken, sessionCookie } from "./cookie";

function setEnv(nodeEnv: string) {
  Object.assign(process.env, TEST_ENV, { MONGODB_URI: "mongodb://127.0.0.1:1", NODE_ENV: nodeEnv });
  resetServerEnvCache();
}

describe("session cookie", () => {
  const originalNodeEnv = process.env.NODE_ENV;
  beforeEach(() => setEnv("test"));
  afterEach(() => {
    (process.env as Record<string, string | undefined>).NODE_ENV = originalNodeEnv;
    resetServerEnvCache();
  });

  it("is HttpOnly, SameSite=Lax, Path=/ and expires with the session", () => {
    const now = new Date("2026-12-25T00:00:00Z");
    const expiresAt = new Date("2027-01-24T00:00:00Z");
    const cookie = sessionCookie("tok", expiresAt, now);
    expect(cookie).toMatch(/^mmm_session=tok; /);
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Path=/");
    expect(cookie).toContain(`Max-Age=${30 * 24 * 60 * 60}`);
    expect(cookie).not.toContain("Secure");
  });

  it("is Secure in production", () => {
    setEnv("production");
    expect(sessionCookie("tok", new Date(Date.now() + 1000))).toContain("Secure");
    expect(clearedSessionCookie()).toContain("Secure");
  });

  it("clears with an empty value and Max-Age=0", () => {
    expect(clearedSessionCookie()).toMatch(/^mmm_session=; .*Max-Age=0/);
  });

  it("reads the token from a Cookie header", () => {
    const request = new Request("http://localhost/", {
      headers: { cookie: "theme=dark; mmm_session=abc_DEF-123; other=1" },
    });
    expect(readSessionToken(request)).toBe("abc_DEF-123");
    expect(parseCookieValue("mmm_session=", "mmm_session")).toBeUndefined();
    expect(parseCookieValue(null, "mmm_session")).toBeUndefined();
    expect(parseCookieValue("xmmm_session=1", "mmm_session")).toBeUndefined();
  });
});
