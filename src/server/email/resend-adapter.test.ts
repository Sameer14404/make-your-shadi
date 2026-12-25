import { describe, expect, it } from "vitest";

import { maskEmails } from "./resend-adapter";

describe("maskEmails", () => {
  it("hides the address but keeps the domain", () => {
    expect(maskEmails("The example.com domain is not verified for no-reply@example.com")).toBe(
      "The example.com domain is not verified for [email]@example.com",
    );
    expect(maskEmails("Invalid `to` field: rahul.v+1@gmail.com")).toBe(
      "Invalid `to` field: [email]@gmail.com",
    );
    expect(maskEmails(undefined)).toBeUndefined();
  });
});
