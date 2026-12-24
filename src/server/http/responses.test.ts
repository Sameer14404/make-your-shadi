import { describe, expect, it } from "vitest";

import {
  created,
  cursorPage,
  errorBody,
  errorResponse,
  noContent,
  ok,
  pagePagination,
  paginated,
  success,
} from "./responses";

describe("response helpers (API_DESIGN §6–§7)", () => {
  it("ok → 200 { data } and no-store", async () => {
    const response = ok({ id: "1" });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(await response.json()).toEqual({ data: { id: "1" } });
  });

  it("created → 201 { data }", async () => {
    const response = created({ id: "2" });
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ data: { id: "2" } });
  });

  it("paginated → { data, pagination: { page, limit, total, totalPages } }", async () => {
    const response = paginated([{ id: "a" }], { page: 1, limit: 50, total: 186 });
    expect(await response.json()).toEqual({
      data: [{ id: "a" }],
      pagination: { page: 1, limit: 50, total: 186, totalPages: 4 },
    });
  });

  it("pagePagination handles empty results", () => {
    expect(pagePagination(1, 20, 0)).toEqual({ page: 1, limit: 20, total: 0, totalPages: 0 });
    expect(pagePagination(2, 20, 40).totalPages).toBe(2);
  });

  it("cursorPage → { data, pagination: { nextCursor } }", async () => {
    expect(await cursorPage([1, 2], "xyz").json()).toEqual({
      data: [1, 2],
      pagination: { nextCursor: "xyz" },
    });
    expect(await cursorPage([], null).json()).toEqual({
      data: [],
      pagination: { nextCursor: null },
    });
  });

  it("success → 200 { success: true }", async () => {
    const response = success();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true });
  });

  it("noContent → 204 with no body", async () => {
    const response = noContent();
    expect(response.status).toBe(204);
    expect(await response.text()).toBe("");
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("errorResponse → { error: { code, message, details? } }", async () => {
    const response = errorResponse(400, "VALIDATION_ERROR", "Invalid request data", {
      email: "Invalid email address",
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid request data",
        details: { email: "Invalid email address" },
      },
    });
    expect(errorBody("NOT_FOUND", "Not found")).toEqual({
      error: { code: "NOT_FOUND", message: "Not found" },
    });
  });

  it("allows overriding headers", () => {
    const response = ok({}, { headers: { "Cache-Control": "public, max-age=60", "X-Test": "1" } });
    expect(response.headers.get("cache-control")).toBe("public, max-age=60");
    expect(response.headers.get("x-test")).toBe("1");
  });
});
