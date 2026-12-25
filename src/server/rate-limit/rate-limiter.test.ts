import { describe, expect, it } from "vitest";

import { setupTestDatabase } from "../../../tests/helpers/test-database";

import { RateLimitModel } from "./model";
import { clientIp, consumeRateLimit, enforceRateLimits } from "./rate-limiter";

setupTestDatabase();

const rule = { scope: "test:ip", limit: 3, windowSeconds: 60 };
const now = new Date("2026-12-25T10:00:30Z");

describe("consumeRateLimit", () => {
  it("allows up to the limit, then blocks until the window ends", async () => {
    const results = [];
    for (let i = 0; i < 4; i++) results.push(await consumeRateLimit(rule, "1.2.3.4", now));
    expect(results.map((r) => r.allowed)).toEqual([true, true, true, false]);
    expect(results[3].retryAfterSeconds).toBe(30);

    const nextWindow = new Date("2026-12-25T10:01:00Z");
    expect((await consumeRateLimit(rule, "1.2.3.4", nextWindow)).allowed).toBe(true);
  });

  it("counts each subject and scope separately", async () => {
    for (let i = 0; i < 3; i++) await consumeRateLimit(rule, "1.2.3.4", now);
    expect((await consumeRateLimit(rule, "5.6.7.8", now)).allowed).toBe(true);
    expect((await consumeRateLimit({ ...rule, scope: "other" }, "1.2.3.4", now)).allowed).toBe(
      true,
    );
  });

  it("is atomic under concurrent attempts", async () => {
    const results = await Promise.all(
      Array.from({ length: 10 }, () => consumeRateLimit(rule, "9.9.9.9", now)),
    );
    expect(results.filter((r) => r.allowed)).toHaveLength(3);
  });

  it("never stores the raw subject and expires at the window end", async () => {
    await consumeRateLimit(rule, "akshay@example.com", now);
    const docs = await RateLimitModel.find().lean();
    expect(docs).toHaveLength(1);
    expect(docs[0].key).not.toContain("akshay");
    expect(docs[0].expiresAt.toISOString()).toBe("2026-12-25T10:01:00.000Z");
  });
});

describe("enforceRateLimits", () => {
  it("throws RATE_LIMITED when any rule is exceeded", async () => {
    const strict = { ...rule, limit: 1 };
    await enforceRateLimits([[strict, "a"]], now);
    await expect(enforceRateLimits([[strict, "a"]], now)).rejects.toMatchObject({
      code: "RATE_LIMITED",
    });
  });
});

describe("clientIp", () => {
  it("uses the first x-forwarded-for entry, then x-real-ip", () => {
    const req = (headers: Record<string, string>) => new Request("http://x/", { headers });
    expect(clientIp(req({ "x-forwarded-for": "1.1.1.1, 10.0.0.1" }))).toBe("1.1.1.1");
    expect(clientIp(req({ "x-real-ip": "2.2.2.2" }))).toBe("2.2.2.2");
    expect(clientIp(req({}))).toBe("unknown");
  });
});
