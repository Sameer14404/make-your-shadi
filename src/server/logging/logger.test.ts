import { describe, expect, it } from "vitest";

import { REDACTED, createLogger, redact, redactString } from "./logger";

function capture() {
  const lines: { level: string; line: string }[] = [];
  const logger = createLogger({
    sink: (level, line) => lines.push({ level, line }),
    minLevel: "debug",
  });
  return { logger, lines, last: () => JSON.parse(lines.at(-1)!.line) };
}

describe("redact()", () => {
  it("redacts sensitive keys at any depth, including arrays", () => {
    const out = redact({
      password: "hunter2",
      user: { name: "Akshay", passwordHash: "$argon2id$..." },
      sessionToken: "abc",
      headers: { Cookie: "mmm_session=abc", authorization: "Bearer xyz", "x-request-id": "r1" },
      items: [
        { resetToken: "r" },
        { apiKey: "k" },
        { AUTH_TOKEN_PEPPER: "p" },
        { CRON_SECRET: "c" },
      ],
      tokenHash: "deadbeef",
    }) as {
      password: string;
      user: Record<string, string>;
      sessionToken: string;
      headers: Record<string, string>;
      items: unknown[];
      tokenHash: string;
    };

    expect(out.password).toBe(REDACTED);
    expect(out.user).toEqual({ name: "Akshay", passwordHash: REDACTED });
    expect(out.sessionToken).toBe(REDACTED);
    expect(out.headers.Cookie).toBe(REDACTED);
    expect(out.headers.authorization).toBe(REDACTED);
    expect(out.headers["x-request-id"]).toBe("r1");
    expect(out.items).toEqual([
      { resetToken: REDACTED },
      { apiKey: REDACTED },
      { AUTH_TOKEN_PEPPER: REDACTED },
      { CRON_SECRET: REDACTED },
    ]);
    expect(out.tokenHash).toBe(REDACTED);
  });

  it("keeps useful, non-sensitive context", () => {
    expect(
      redact({
        requestId: "r1",
        userId: "u1",
        weddingId: "w1",
        method: "GET",
        status: 404,
        duration: 12,
      }),
    ).toEqual({
      requestId: "r1",
      userId: "u1",
      weddingId: "w1",
      method: "GET",
      status: 404,
      duration: 12,
    });
  });

  it("removes signed R2/S3 URLs entirely", () => {
    const signed =
      "https://acc.r2.cloudflarestorage.com/bucket/weddings/1/gallery/a.jpg?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=AKIA%2F20261224&X-Amz-Signature=abc123";
    expect(redactString(signed)).toBe("[REDACTED_SIGNED_URL]");
    expect(redact({ uploadUrl: signed, url: signed })).toEqual({
      uploadUrl: "[REDACTED_SIGNED_URL]",
      url: "[REDACTED_SIGNED_URL]",
    });
  });

  it.each([
    ["/invite/Fkm28KmSx92Labc", "/invite/[REDACTED]"],
    ["/join/Fkm28KmSx92Labc", "/join/[REDACTED]"],
    ["/signup?next=/join/abc", "/signup?next=/join/[REDACTED]"],
    ["/gallery/7hP3kD9a?x=1", "/gallery/[REDACTED]?x=1"],
    ["/api/public/invitations/tok123/rsvp", "/api/public/invitations/[REDACTED]/rsvp"],
    ["/api/public/galleries/tok/upload-url", "/api/public/galleries/[REDACTED]/upload-url"],
    ["/api/public/member-invitations/tok", "/api/public/member-invitations/[REDACTED]"],
    ["/api/member-invitations/tok/accept", "/api/member-invitations/[REDACTED]/accept"],
    ["https://makemymarriage.com/invite/abc", "https://makemymarriage.com/invite/[REDACTED]"],
    ["/reset-password?token=abc&x=1", "/reset-password?token=[REDACTED]&x=1"],
    ["Authorization: Bearer abc.def", "Authorization: Bearer [REDACTED]"],
  ])("redacts token-bearing string %s", (input, expected) => {
    expect(redactString(input)).toBe(expected);
  });

  it("leaves ordinary paths alone", () => {
    expect(redactString("/api/events/65abc1234567890abcdef123")).toBe(
      "/api/events/65abc1234567890abcdef123",
    );
  });

  it("serialises errors and redacts their messages", () => {
    const error = new Error("failed for /invite/secret-token");
    const out = redact({ error }) as { error: Record<string, unknown> };
    expect(out.error.name).toBe("Error");
    expect(out.error.message).toBe("failed for /invite/[REDACTED]");
  });

  it("handles circular references", () => {
    const value: Record<string, unknown> = { a: 1 };
    value.self = value;
    expect(redact(value)).toEqual({ a: 1, self: "[Circular]" });
  });
});

describe("createLogger()", () => {
  it("writes structured JSON with level, time and message", () => {
    const { logger, last } = capture();
    logger.info("Request completed", { route: "/api/events", status: 200 });
    expect(last()).toMatchObject({
      level: "info",
      msg: "Request completed",
      route: "/api/events",
      status: 200,
    });
    expect(typeof last().time).toBe("string");
  });

  it("redacts context and messages before writing", () => {
    const { logger, lines } = capture();
    logger.error("Login failed for /invite/abc", { password: "hunter2", email: "a@example.com" });
    const line = lines[0].line;
    expect(line).not.toContain("hunter2");
    expect(line).not.toContain("/invite/abc");
    expect(JSON.parse(line).password).toBe(REDACTED);
  });

  it("child loggers merge context, still redacted", () => {
    const { logger, last } = capture();
    logger.child({ requestId: "r1", token: "t" }).warn("x", { weddingId: "w1" });
    expect(last()).toMatchObject({
      requestId: "r1",
      token: REDACTED,
      weddingId: "w1",
      level: "warn",
    });
  });

  it("respects the minimum level", () => {
    const lines: string[] = [];
    const logger = createLogger({ sink: (_l, line) => lines.push(line), minLevel: "warn" });
    logger.debug("d");
    logger.info("i");
    logger.warn("w");
    expect(lines).toHaveLength(1);
  });

  it("context cannot override level or message", () => {
    const { logger, last } = capture();
    logger.info("real", { level: "error", msg: "fake" });
    expect(last()).toMatchObject({ level: "info", msg: "real" });
  });
});
