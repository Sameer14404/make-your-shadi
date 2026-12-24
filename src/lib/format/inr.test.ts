import { describe, expect, it } from "vitest";

import { formatInrFromPaise } from "./inr";

describe("formatInrFromPaise", () => {
  it.each([
    [0, "₹0"],
    [5, "₹0.05"],
    [50, "₹0.50"],
    [100, "₹1"],
    [99999, "₹999.99"],
    [100000, "₹1,000"],
    [123450, "₹1,234.50"],
    [1000000, "₹10,000"],
    [10000000, "₹1,00,000"],
    [124500000, "₹12,45,000"],
    [174250000, "₹17,42,500"],
    [60000000, "₹6,00,000"],
    [1000000000, "₹1,00,00,000"],
    [12345678901, "₹12,34,56,789.01"],
  ])("%i paise → %s", (paise, expected) => {
    expect(formatInrFromPaise(paise)).toBe(expected);
  });

  it("formats negative amounts", () => {
    expect(formatInrFromPaise(-123450)).toBe("-₹1,234.50");
  });

  it("supports bigint beyond the safe-integer range", () => {
    expect(formatInrFromPaise(BigInt("900719925474099100"))).toBe("₹9,00,71,99,25,47,40,991");
  });

  it.each([1.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 2])(
    "rejects non-integer or unsafe input %s",
    (value) => {
      expect(() => formatInrFromPaise(value)).toThrow(RangeError);
    },
  );
});
