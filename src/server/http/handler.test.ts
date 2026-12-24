import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { createLogger } from "@/server/logging/logger";

import { AppError } from "./app-error";
import {
  MAX_JSON_BODY_BYTES,
  parseJson,
  parseParams,
  parseQuery,
  route,
  toErrorResponse,
} from "./handler";

function captureLogger() {
  const lines: string[] = [];
  const logger = createLogger({ sink: (_level, line) => lines.push(line), minLevel: "debug" });
  return { logger, lines };
}

const request = (url = "http://localhost/api/test", init?: RequestInit) => new Request(url, init);

describe("route()", () => {
  it("passes successful responses through", async () => {
    const handler = route(async () => Response.json({ data: 1 }));
    const response = await handler(request(), {});
    expect(response.status).toBe(200);
  });

  it("maps AppError to its status and body", async () => {
    const handler = route(async () => {
      throw new AppError("NOT_FOUND", "Event not found");
    });
    const response = await handler(request(), {});
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: { code: "NOT_FOUND", message: "Event not found" },
    });
  });

  it("maps business codes with explicit status", async () => {
    const handler = route(async () => {
      throw new AppError("LAST_ADMIN", "A wedding needs at least one admin", { status: 409 });
    });
    const response = await handler(request(), {});
    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe("LAST_ADMIN");
  });

  it("maps ZodError to 400 VALIDATION_ERROR with field details", async () => {
    const handler = route(async () => {
      z.object({ email: z.email("Invalid email address") }).parse({ email: "nope" });
      return new Response();
    });
    const response = await handler(request(), {});
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid request data",
        details: { email: "Invalid email address" },
      },
    });
  });

  it("returns a generic 500 for unexpected errors without leaking message or stack", async () => {
    const { logger, lines } = captureLogger();
    const handler = route(
      async () => {
        throw new Error("connect ECONNREFUSED mongodb://admin:hunter2@db/secret-internal");
      },
      { logger },
    );
    const response = await handler(request("http://localhost/api/events"), {});
    const text = await response.text();

    expect(response.status).toBe(500);
    expect(JSON.parse(text)).toEqual({
      error: { code: "INTERNAL_ERROR", message: "Something went wrong. Please try again" },
    });
    expect(text).not.toMatch(/ECONNREFUSED|hunter2|stack|at /);

    expect(lines).toHaveLength(1);
    const log = JSON.parse(lines[0]);
    expect(log).toMatchObject({ level: "error", method: "GET", path: "/api/events", status: 500 });
  });

  it("hides internal messages on explicit 5xx AppErrors", async () => {
    const { logger } = captureLogger();
    const response = toErrorResponse(
      new AppError("EXTERNAL_SERVICE_ERROR", "Google said REQUEST_DENIED for key abc"),
      undefined,
      logger,
    );
    expect(response.status).toBe(503);
    expect((await response.json()).error.message).toBe(
      "A connected service is temporarily unavailable",
    );
  });

  it("does not log expected 4xx errors", async () => {
    const { logger, lines } = captureLogger();
    toErrorResponse(new AppError("FORBIDDEN"), request(), logger);
    expect(lines).toHaveLength(0);
  });
});

describe("parseJson()", () => {
  const schema = z.object({ name: z.string().min(1) });
  const jsonRequest = (body: string, headers: Record<string, string> = {}) =>
    request("http://localhost/api/x", {
      method: "POST",
      body,
      headers: { "content-type": "application/json", ...headers },
    });

  it("parses a valid body", async () => {
    await expect(parseJson(jsonRequest('{"name":"Rajesh"}'), schema)).resolves.toEqual({
      name: "Rajesh",
    });
  });

  it("rejects malformed JSON as VALIDATION_ERROR", async () => {
    const error = await parseJson(jsonRequest("{oops"), schema).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).code).toBe("VALIDATION_ERROR");
    const response = toErrorResponse(error);
    expect(response.status).toBe(400);
  });

  it("rejects non-JSON content types", async () => {
    const req = request("http://localhost/api/x", {
      method: "POST",
      body: "name=x",
      headers: { "content-type": "text/plain" },
    });
    await expect(parseJson(req, schema)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("rejects bodies over the 8 KiB limit", async () => {
    const big = JSON.stringify({ name: "x".repeat(MAX_JSON_BODY_BYTES) });
    await expect(parseJson(jsonRequest(big), schema)).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
      message: "Request body is too large",
    });
  });

  it("returns field details for schema failures", async () => {
    await expect(parseJson(jsonRequest('{"name":""}'), schema)).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
      details: { name: expect.any(String) },
    });
  });

  it("rejects unknown keys when the schema is strict", async () => {
    await expect(
      parseJson(jsonRequest('{"name":"a","weddingId":"x"}'), schema.strict()),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });
});

describe("parseQuery() and parseParams()", () => {
  it("parses and coerces query params", () => {
    const schema = z.object({
      page: z.coerce.number().int().min(1).default(1),
      status: z.string().optional(),
    });
    expect(parseQuery(request("http://localhost/api/tasks?page=2&status=TODO"), schema)).toEqual({
      page: 2,
      status: "TODO",
    });
    expect(() => parseQuery(new URL("http://localhost/?page=0"), schema)).toThrow(AppError);
  });

  it("collects repeated keys into arrays", () => {
    const schema = z.object({ id: z.array(z.string()) });
    expect(parseQuery(new URLSearchParams("id=a&id=b"), schema)).toEqual({ id: ["a", "b"] });
  });

  it("validates awaited route params", async () => {
    const schema = z.object({ eventId: z.string().length(24) });
    await expect(parseParams(Promise.resolve({ eventId: "x" }), schema)).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
      details: { eventId: expect.any(String) },
    });
  });
});

describe("logger integration", () => {
  it("uses console by default without throwing", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await route(async () => {
      throw new Error("boom");
    })(request(), {});
    expect(response.status).toBe(500);
    expect(spy).toHaveBeenCalledOnce();
  });
});
