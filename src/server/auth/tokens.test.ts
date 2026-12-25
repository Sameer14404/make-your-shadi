import { describe, expect, it } from "vitest";

import { generateToken, hashToken } from "./tokens";

const pepper = "p".repeat(32);

describe("session tokens", () => {
  it("generates 256-bit, cookie-safe, unique tokens", () => {
    const tokens = new Set(Array.from({ length: 100 }, generateToken));
    expect(tokens.size).toBe(100);
    for (const token of tokens) expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it("stores an HMAC, never the raw token", () => {
    const token = generateToken();
    const hash = hashToken(token, pepper);
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hash).not.toContain(token);
    expect(hashToken(token, pepper)).toBe(hash);
  });

  it("depends on the pepper", () => {
    const token = generateToken();
    expect(hashToken(token, pepper)).not.toBe(hashToken(token, "q".repeat(32)));
  });
});
