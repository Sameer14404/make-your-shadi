import { describe, expect, it } from "vitest";

import { baseSlug, nextFreeSlug, slugPart } from "./slug";

describe("wedding slug", () => {
  it("is bride-groom-DDMMYYYY", () => {
    expect(baseSlug("Princi", "Akshay", "2027-02-14")).toBe("princi-akshay-14022027");
  });

  it("normalizes names", () => {
    expect(slugPart("  Anne-Marie  D'Souza ")).toBe("anne-marie-d-souza");
    expect(slugPart("Zoë")).toBe("zoe");
    expect(slugPart("a".repeat(50))).toHaveLength(30);
  });

  it("falls back when names have no Latin letters", () => {
    expect(baseSlug("प्रिया", "राहुल", "2027-02-14")).toBe("wedding-14022027");
    expect(baseSlug("प्रिया", "Rahul", "2027-02-14")).toBe("rahul-14022027");
  });

  it("adds a suffix on collision", () => {
    const base = "princi-akshay-14022027";
    expect(nextFreeSlug(base, [])).toBe(base);
    expect(nextFreeSlug(base, [base])).toBe(`${base}-2`);
    expect(nextFreeSlug(base, [base, `${base}-2`, `${base}-4`])).toBe(`${base}-3`);
  });
});
