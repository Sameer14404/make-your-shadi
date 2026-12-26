import { afterEach, describe, expect, it, vi } from "vitest";

import { submitAuth } from "./submit-auth";

const respond = (status: number, body?: unknown) =>
  vi.fn(async () =>
    body === undefined
      ? new Response("<html>Bad gateway</html>", { status })
      : Response.json(body, { status }),
  ) as unknown as typeof fetch;

afterEach(() => vi.unstubAllGlobals());

describe("submitAuth", () => {
  it("returns data on success and posts JSON", async () => {
    const fetchMock = respond(200, { data: { user: { id: "1" }, hasWedding: false } });
    const outcome = await submitAuth("/api/auth/login", { email: "a@b.co" }, fetchMock);
    expect(outcome).toEqual({ ok: true, data: { user: { id: "1" }, hasWedding: false } });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/login",
      expect.objectContaining({ method: "POST", body: '{"email":"a@b.co"}' }),
    );
  });

  it("accepts a delete's { success: true }, but not an empty success", async () => {
    expect(await submitAuth("/x", {}, respond(200, { success: true }), "DELETE")).toEqual({
      ok: true,
      data: undefined,
    });
    expect(await submitAuth("/x", {}, respond(200, {}))).toEqual({ ok: false, kind: "server" });
  });

  it("maps validation and duplicate-email errors to field errors", async () => {
    const details = { email: "Enter a valid email address" };
    expect(
      await submitAuth("/x", {}, respond(400, { error: { code: "VALIDATION_ERROR", details } })),
    ).toEqual({ ok: false, kind: "fields", fieldErrors: details });
    expect(
      await submitAuth(
        "/x",
        {},
        respond(409, { error: { code: "EMAIL_ALREADY_EXISTS", details: { email: "taken" } } }),
      ),
    ).toEqual({ ok: false, kind: "fields", fieldErrors: { email: "taken" } });
  });

  it("maps 401 to invalid credentials with the server's generic message", async () => {
    const outcome = await submitAuth(
      "/x",
      {},
      respond(401, { error: { code: "UNAUTHENTICATED", message: "Invalid email or password." } }),
    );
    expect(outcome).toEqual({
      ok: false,
      kind: "invalid-credentials",
      message: "Invalid email or password.",
    });
  });

  it("maps a 409 without field details to a conflict with its code", async () => {
    const outcome = await submitAuth(
      "/x",
      {},
      respond(409, {
        error: { code: "ALREADY_HAS_WEDDING", message: "You already have a wedding." },
      }),
    );
    expect(outcome).toEqual({
      ok: false,
      kind: "conflict",
      code: "ALREADY_HAS_WEDDING",
      message: "You already have a wedding.",
    });
  });

  it("maps a 404 NOT_FOUND to not-found", async () => {
    const outcome = await submitAuth(
      "/x",
      {},
      respond(404, { error: { code: "NOT_FOUND", message: "You don't have a wedding yet" } }),
    );
    expect(outcome).toEqual({
      ok: false,
      kind: "not-found",
      message: "You don't have a wedding yet",
    });
  });

  it("sends PATCH when asked", async () => {
    const fetchMock = respond(200, { data: { ok: 1 } });
    await submitAuth("/x", { a: 1 }, fetchMock, "PATCH");
    expect(fetchMock).toHaveBeenCalledWith("/x", expect.objectContaining({ method: "PATCH" }));
  });

  it("maps 429 to rate-limited", async () => {
    const outcome = await submitAuth(
      "/x",
      {},
      respond(429, { error: { code: "RATE_LIMITED", message: "Too many attempts." } }),
    );
    expect(outcome).toEqual({ ok: false, kind: "rate-limited", message: "Too many attempts." });
  });

  it("treats 5xx, 403 and non-JSON answers as a server problem, keeping the code", async () => {
    expect(await submitAuth("/x", {}, respond(500, { error: { code: "INTERNAL_ERROR" } }))).toEqual(
      { ok: false, kind: "server", code: "INTERNAL_ERROR" },
    );
    expect(await submitAuth("/x", {}, respond(403, { error: { code: "FORBIDDEN" } }))).toEqual({
      ok: false,
      kind: "server",
      code: "FORBIDDEN",
    });
    expect(await submitAuth("/x", {}, respond(502))).toEqual({ ok: false, kind: "server" });
  });

  it("reports offline when the request fails or the browser is offline", async () => {
    const failing = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    }) as unknown as typeof fetch;
    expect(await submitAuth("/x", {}, failing)).toEqual({ ok: false, kind: "offline" });

    vi.stubGlobal("navigator", { onLine: false });
    const neverCalled = respond(200, { data: {} });
    expect(await submitAuth("/x", {}, neverCalled)).toEqual({ ok: false, kind: "offline" });
    expect(neverCalled).not.toHaveBeenCalled();
  });
});
