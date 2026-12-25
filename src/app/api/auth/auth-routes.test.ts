import { describe, expect, it, vi } from "vitest";

import { SessionModel } from "@/modules/auth/session-model";
import { UserModel } from "@/modules/users/model";
import { hashToken } from "@/server/auth/tokens";

import { apiRequest, cookieFrom, setupTestDatabase } from "../../../../tests/helpers/test-database";

import { POST as loginPost } from "./login/route";
import { POST as logoutPost } from "./logout/route";
import { GET as meGet } from "./me/route";
import { POST as signupPost } from "./signup/route";

setupTestDatabase();

const akshay = {
  name: "Akshay Saini",
  email: "Akshay.Saini@Example.com",
  password: "strong-password",
};
const princi = { name: "Princi", email: "princi@example.com", password: "another-password" };

const signup = (body: unknown, options: Parameters<typeof apiRequest>[1] = {}) =>
  signupPost(apiRequest("/api/auth/signup", { body, ...options }), {});
const login = (body: unknown, options: Parameters<typeof apiRequest>[1] = {}) =>
  loginPost(apiRequest("/api/auth/login", { body, ...options }), {});
const me = (cookie?: string) => meGet(apiRequest("/api/auth/me", { method: "GET", cookie }), {});
const logout = (cookie?: string, options: Parameters<typeof apiRequest>[1] = {}) =>
  logoutPost(apiRequest("/api/auth/logout", { cookie, ...options }), {});

async function signedIn(user = akshay) {
  const response = await signup(user);
  expect(response.status).toBe(201);
  return cookieFrom(response);
}

describe("POST /api/auth/signup", () => {
  it("creates the account, signs it in and returns the documented shape", async () => {
    const response = await signup(akshay);
    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body).toEqual({
      data: {
        user: {
          id: expect.stringMatching(/^[a-f0-9]{24}$/),
          name: akshay.name,
          email: akshay.email,
        },
        hasWedding: false,
      },
    });
    expect(response.headers.get("cache-control")).toBe("no-store");

    const setCookie = response.headers.get("set-cookie") ?? "";
    expect(setCookie).toMatch(/^mmm_session=[A-Za-z0-9_-]{43}; /);
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=Lax");
  });

  it("stores an argon2id hash and a normalized email, never the password", async () => {
    await signup(akshay);
    const user = await UserModel.findOne().lean();
    expect(user?.emailNormalized).toBe("akshay.saini@example.com");
    expect(user?.email).toBe(akshay.email);
    expect(user?.passwordHash).toMatch(/^\$argon2id\$/);
    expect(JSON.stringify(user)).not.toContain(akshay.password);
  });

  it("stores only the HMAC of the session token", async () => {
    const response = await signup(akshay);
    const token = cookieFrom(response).split("=")[1];
    const session = await SessionModel.findOne().lean();
    expect(session?.tokenHash).toBe(hashToken(token));
    expect(JSON.stringify(session)).not.toContain(token);
    const ttlDays = (session!.expiresAt.getTime() - Date.now()) / 86_400_000;
    expect(ttlDays).toBeGreaterThan(29.9);
    expect(ttlDays).toBeLessThanOrEqual(30);
  });

  it("rejects a duplicate email, ignoring case and spaces", async () => {
    await signup(akshay);
    const response = await signup({ ...princi, email: "  akshay.saini@EXAMPLE.com " });
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: {
        code: "EMAIL_ALREADY_EXISTS",
        message: "An account with this email already exists.",
        details: { email: "An account with this email already exists." },
      },
    });
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(await UserModel.countDocuments()).toBe(1);
  });

  it("creates only one account when two signups race for the same email", async () => {
    const results = await Promise.all([signup(akshay), signup({ ...akshay, name: "Twin" })]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await UserModel.countDocuments()).toBe(1);
  });

  it("removes the new account if its session can't be saved, so retrying works", async () => {
    const spy = vi.spyOn(SessionModel, "create").mockRejectedValueOnce(new Error("db down"));
    expect((await signup(akshay)).status).toBe(500);
    spy.mockRestore();
    expect(await UserModel.countDocuments()).toBe(0);
    expect((await signup(akshay)).status).toBe(201);
  });

  it("returns field errors for invalid input", async () => {
    const response = await signup({ name: "", email: "nope", password: "short" });
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.details).toEqual({
      name: "Enter your name",
      email: "Enter a valid email address",
      password: "Use at least 8 characters",
    });
    expect(await UserModel.countDocuments()).toBe(0);
  });

  it("rejects unknown fields such as a role or weddingId", async () => {
    const response = await signup({ ...akshay, role: "ADMIN", weddingId: "a".repeat(24) });
    expect(response.status).toBe(400);
    expect(await UserModel.countDocuments()).toBe(0);
  });

  it("rejects non-JSON and oversized bodies", async () => {
    const form = new Request("http://localhost:3000/api/auth/signup", {
      method: "POST",
      headers: { origin: "http://localhost:3000", "content-type": "text/plain" },
      body: "name=x",
    });
    expect((await signupPost(form, {})).status).toBe(400);
    expect((await signup({ ...akshay, name: "a".repeat(9000) })).status).toBe(400);
  });

  it("blocks cross-site signups (CSRF)", async () => {
    const response = await signup(akshay, { origin: "https://evil.example" });
    expect(response.status).toBe(403);
    expect(await UserModel.countDocuments()).toBe(0);
  });

  it("rate limits signups per IP (10 per hour)", async () => {
    const statuses = [];
    for (let i = 0; i < 11; i++) {
      const response = await signup(
        { ...akshay, email: `user${i}@example.com` },
        { ip: "203.0.113.7" },
      );
      statuses.push(response.status);
    }
    expect(statuses.slice(0, 10).every((s) => s === 201)).toBe(true);
    expect(statuses[10]).toBe(429);
    // Another IP is unaffected.
    expect((await signup(princi, { ip: "198.51.100.1" })).status).toBe(201);
  });
});

describe("POST /api/auth/login", () => {
  it("signs in with the right password, ignoring email case", async () => {
    await signup(akshay);
    const response = await login({ email: "akshay.saini@example.com", password: akshay.password });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      data: {
        user: { id: expect.any(String), name: akshay.name, email: akshay.email },
        hasWedding: false,
      },
    });
    expect(response.headers.get("set-cookie")).toMatch(/^mmm_session=/);
    expect(await SessionModel.countDocuments()).toBe(2);
  });

  it("ends the session from the old cookie when signing in again", async () => {
    const first = await signedIn();
    const response = await login(
      { email: akshay.email, password: akshay.password },
      { cookie: first },
    );
    expect(response.status).toBe(200);
    expect((await me(first)).status).toBe(401);
    expect((await me(cookieFrom(response))).status).toBe(200);
    expect(await SessionModel.countDocuments()).toBe(1);
  });

  it("gives the same answer for a wrong password and an unknown email", async () => {
    await signup(akshay);
    const wrong = await login({ email: akshay.email, password: "wrong-password" });
    const unknown = await login({ email: "nobody@example.com", password: "wrong-password" });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    const expected = { error: { code: "UNAUTHENTICATED", message: "Invalid email or password." } };
    expect(await wrong.json()).toEqual(expected);
    expect(await unknown.json()).toEqual(expected);
    expect(wrong.headers.get("set-cookie")).toBeNull();
  });

  it("returns field errors for missing input", async () => {
    const response = await login({ email: "", password: "" });
    expect(response.status).toBe(400);
    expect((await response.json()).error.details).toEqual({
      email: "Enter your email address",
      password: "Enter your password",
    });
  });

  it("rate limits attempts per email (10 per 15 minutes), even with the right password", async () => {
    await signup(akshay);
    for (let i = 0; i < 10; i++) {
      const response = await login(
        { email: akshay.email, password: "wrong-password" },
        { ip: `198.51.100.${i}` },
      );
      expect(response.status).toBe(401);
    }
    const blocked = await login(
      { email: akshay.email, password: akshay.password },
      { ip: "192.0.2.1" },
    );
    expect(blocked.status).toBe(429);
    expect((await blocked.json()).error.code).toBe("RATE_LIMITED");
  });

  it("rate limits attempts per IP (30 per 15 minutes) across emails", async () => {
    for (let i = 0; i < 30; i++) {
      await login({ email: `x${i}@example.com`, password: "whatever1" }, { ip: "203.0.113.9" });
    }
    const blocked = await login(
      { email: "new@example.com", password: "whatever1" },
      { ip: "203.0.113.9" },
    );
    expect(blocked.status).toBe(429);
  }, 30_000);

  it("blocks cross-site logins (CSRF)", async () => {
    await signup(akshay);
    const response = await login(
      { email: akshay.email, password: akshay.password },
      { origin: "https://evil.example" },
    );
    expect(response.status).toBe(403);
  });
});

describe("GET /api/auth/me", () => {
  it("returns the signed-in user with no wedding yet", async () => {
    const cookie = await signedIn();
    const response = await me(cookie);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      data: {
        user: { id: expect.any(String), name: akshay.name, email: akshay.email },
        membership: null,
        wedding: null,
      },
    });
  });

  it("returns 401 without a cookie or with a forged one", async () => {
    expect((await me()).status).toBe(401);
    expect((await me("mmm_session=not-a-real-token")).status).toBe(401);
    expect((await me(`mmm_session=${"A".repeat(43)}`)).status).toBe(401);
  });

  it("returns 401 for an expired session", async () => {
    const cookie = await signedIn();
    await SessionModel.updateMany({}, { expiresAt: new Date(Date.now() - 1000) });
    expect((await me(cookie)).status).toBe(401);
  });

  it("returns 401 when the user no longer exists", async () => {
    const cookie = await signedIn();
    await UserModel.deleteMany({});
    expect((await me(cookie)).status).toBe(401);
  });

  it("keeps sessions apart: each cookie returns its own user", async () => {
    const akshayCookie = await signedIn(akshay);
    const princiCookie = await signedIn(princi);
    expect((await (await me(akshayCookie)).json()).data.user.email).toBe(akshay.email);
    expect((await (await me(princiCookie)).json()).data.user.email).toBe(princi.email);
  });

  it("never returns the password hash", async () => {
    const cookie = await signedIn();
    expect(JSON.stringify(await (await me(cookie)).json())).not.toContain("argon2");
  });
});

describe("POST /api/auth/logout", () => {
  it("ends the session and clears the cookie", async () => {
    const cookie = await signedIn();
    const response = await logout(cookie);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true });
    expect(response.headers.get("set-cookie")).toMatch(/^mmm_session=; .*Max-Age=0/);
    expect(await SessionModel.countDocuments()).toBe(0);
    expect((await me(cookie)).status).toBe(401);
  });

  it("only ends the current session, not the user's other devices", async () => {
    const first = await signedIn();
    const second = cookieFrom(await login({ email: akshay.email, password: akshay.password }));
    await logout(first);
    expect((await me(first)).status).toBe(401);
    expect((await me(second)).status).toBe(200);
  });

  it("returns 401 without a session but still clears the cookie", async () => {
    const response = await logout("mmm_session=stale");
    expect(response.status).toBe(401);
    expect(response.headers.get("set-cookie")).toMatch(/Max-Age=0/);
  });

  it("blocks cross-site logout (CSRF) and keeps the session", async () => {
    const cookie = await signedIn();
    const response = await logout(cookie, { origin: "https://evil.example" });
    expect(response.status).toBe(403);
    expect((await me(cookie)).status).toBe(200);
  });
});
