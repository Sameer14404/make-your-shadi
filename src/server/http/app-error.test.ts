import { describe, expect, it } from "vitest";

import { AppError, ERROR_CODES, defaultMessageFor, isAppError } from "./app-error";
import { STATUS_BY_CODE, statusForError } from "./status";

describe("AppError", () => {
  it("carries code, message, details and status", () => {
    const error = new AppError("VALIDATION_ERROR", "Invalid request data", {
      details: { email: "Invalid email address" },
    });
    expect(error).toBeInstanceOf(Error);
    expect(isAppError(error)).toBe(true);
    expect(error.code).toBe("VALIDATION_ERROR");
    expect(error.message).toBe("Invalid request data");
    expect(error.details).toEqual({ email: "Invalid email address" });
    expect(error.status).toBeUndefined();
  });

  it("falls back to a default message per code", () => {
    expect(new AppError("NOT_FOUND").message).toBe(defaultMessageFor("NOT_FOUND"));
    expect(defaultMessageFor("SOMETHING_CUSTOM")).toBe(defaultMessageFor("INTERNAL_ERROR"));
  });

  it("keeps the cause", () => {
    const cause = new Error("db down");
    expect(new AppError("INTERNAL_ERROR", undefined, { cause }).cause).toBe(cause);
  });

  it("is distinguishable from plain errors", () => {
    expect(isAppError(new Error("x"))).toBe(false);
    expect(isAppError({ code: "NOT_FOUND" })).toBe(false);
  });
});

describe("statusForError (API_DESIGN §9)", () => {
  it.each([
    ["VALIDATION_ERROR", 400],
    ["INVALID_TOKEN", 400],
    ["TOKEN_EXPIRED", 400],
    ["UPLOAD_ERROR", 400],
    ["UNAUTHENTICATED", 401],
    ["FORBIDDEN", 403],
    ["NOT_FOUND", 404],
    ["CONFLICT", 409],
    ["RATE_LIMITED", 429],
    ["EXTERNAL_SERVICE_ERROR", 503],
    ["INTERNAL_ERROR", 500],
  ] as const)("%s → %i", (code, status) => {
    expect(statusForError(new AppError(code))).toBe(status);
  });

  it("maps every standard code", () => {
    expect(Object.keys(STATUS_BY_CODE).sort()).toEqual([...ERROR_CODES].sort());
  });

  it("uses an explicit status for business codes", () => {
    expect(statusForError(new AppError("EMAIL_ALREADY_EXISTS", "Taken", { status: 409 }))).toBe(
      409,
    );
    expect(statusForError(new AppError("LAST_ADMIN", "Need an admin", { status: 409 }))).toBe(409);
    expect(statusForError(new AppError("GUEST_LIMIT_EXCEEDED", "Too many", { status: 400 }))).toBe(
      400,
    );
  });

  it("treats unknown codes without a status as 500", () => {
    expect(statusForError(new AppError("MYSTERY"))).toBe(500);
  });

  it("ignores non-error status overrides", () => {
    expect(statusForError(new AppError("NOT_FOUND", undefined, { status: 200 }))).toBe(404);
    expect(statusForError(new AppError("CONFLICT", undefined, { status: 99.5 }))).toBe(409);
  });
});
