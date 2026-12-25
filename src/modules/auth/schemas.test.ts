import { describe, expect, it } from "vitest";

import { loginSchema, normalizeEmail, signupSchema } from "./schemas";

const valid = { name: "Akshay Saini", email: "akshay@example.com", password: "strong-pass" };

function errors(input: unknown) {
  const result = signupSchema.safeParse(input);
  return result.success
    ? {}
    : Object.fromEntries(result.error.issues.map((i) => [i.path[0], i.message]));
}

describe("signup validation", () => {
  it("accepts a valid signup and trims name and email", () => {
    expect(
      signupSchema.parse({ ...valid, name: "  Akshay  ", email: " akshay@example.com " }),
    ).toEqual({ ...valid, name: "Akshay" });
  });

  it("requires name, email and password", () => {
    expect(errors({})).toEqual({
      name: "Enter your name",
      email: "Enter your email address",
      password: "Enter a password",
    });
    expect(errors({ ...valid, name: "   " }).name).toBe("Enter your name");
  });

  it("rejects invalid emails", () => {
    expect(errors({ ...valid, email: "not-an-email" }).email).toBe("Enter a valid email address");
    expect(errors({ ...valid, email: `${"a".repeat(250)}@x.co` }).email).toBe(
      "Enter a valid email address",
    );
  });

  it("enforces 8–128 character passwords with no other rules", () => {
    expect(errors({ ...valid, password: "1234567" }).password).toBe("Use at least 8 characters");
    expect(errors({ ...valid, password: "a".repeat(129) }).password).toBe(
      "Use 128 characters or fewer",
    );
    expect(signupSchema.safeParse({ ...valid, password: "aaaaaaaa" }).success).toBe(true);
    expect(signupSchema.safeParse({ ...valid, password: "a".repeat(128) }).success).toBe(true);
  });

  it("does not trim passwords", () => {
    expect(signupSchema.parse({ ...valid, password: "  spaced  " }).password).toBe("  spaced  ");
  });

  it("caps the name length", () => {
    expect(errors({ ...valid, name: "a".repeat(101) }).name).toBe("Use 100 characters or fewer");
  });

  it("rejects unknown fields (strict)", () => {
    expect(signupSchema.safeParse({ ...valid, role: "ADMIN" }).success).toBe(false);
    expect(
      loginSchema.safeParse({ email: valid.email, password: "x", weddingId: "1" }).success,
    ).toBe(false);
  });
});

describe("login validation", () => {
  it("only checks that a password is present (rules belong to signup)", () => {
    expect(loginSchema.safeParse({ email: valid.email, password: "short" }).success).toBe(true);
    const result = loginSchema.safeParse({ email: valid.email, password: "" });
    expect(result.success).toBe(false);
  });
});

describe("normalizeEmail", () => {
  it("trims and lowercases without provider-specific rewriting", () => {
    expect(normalizeEmail("  Akshay.Saini+x@Gmail.com ")).toBe("akshay.saini+x@gmail.com");
  });
});
