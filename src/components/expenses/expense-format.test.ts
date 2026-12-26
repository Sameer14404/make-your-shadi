import { describe, expect, it } from "vitest";

import {
  NO_FILTERS,
  addDays,
  filterQuery,
  formatExpenseDate,
  paiseToRupeeText,
  parseRupeesToPaise,
  rangeDates,
  shareOf,
} from "./expense-format";

describe("parseRupeesToPaise", () => {
  it.each([
    ["90000", 9_000_000],
    ["1,50,000", 15_000_000],
    ["₹ 1,50,000.50", 15_000_050],
    ["0.5", 50],
    ["12.", 1200],
    ["0.07", 7],
    ["10000000000", 1_000_000_000_000],
  ])("%s → %d paise", (text, paise) => {
    expect(parseRupeesToPaise(text)).toBe(paise);
  });

  it.each(["", "0", "0.00", "-5", "1.234", "abc", "1e5", "10000000000.01", "1.2.3"])(
    "rejects %j",
    (text) => {
      expect(parseRupeesToPaise(text)).toBeNull();
    },
  );

  it("avoids floating-point drift", () => {
    expect(parseRupeesToPaise("0.29")).toBe(29);
    expect(parseRupeesToPaise("1234567.89")).toBe(123_456_789);
  });
});

describe("dates and filters", () => {
  it("round-trips paise to field text", () => {
    expect(paiseToRupeeText(15_000_050)).toBe("150000.50");
    expect(paiseToRupeeText(9_000_000)).toBe("90000");
  });

  it("formats and shifts calendar days", () => {
    expect(formatExpenseDate("2027-01-12")).toBe("12 Jan 2027");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });

  it("turns date ranges into from/to from the wedding's today", () => {
    expect(rangeDates("7d", "2027-01-12", NO_FILTERS)).toEqual({
      from: "2027-01-06",
      to: "2027-01-12",
    });
    expect(rangeDates("month", "2027-01-12", NO_FILTERS)).toEqual({
      from: "2027-01-01",
      to: "2027-01-12",
    });
    expect(rangeDates("custom", "2027-01-12", { from: "2026-12-01", to: "" })).toEqual({
      from: "2026-12-01",
    });
    expect(rangeDates("", "2027-01-12", NO_FILTERS)).toEqual({});
    expect(rangeDates("custom", "2027-01-12", { from: "2027-01-10", to: "2027-01-01" })).toEqual({
      from: "2027-01-01",
      to: "2027-01-10",
    });
  });

  it("builds the API query", () => {
    expect(filterQuery(NO_FILTERS, "  ", "2027-01-12")).toBe("");
    expect(
      filterQuery(
        { ...NO_FILTERS, category: "CATERING", eventId: "none", range: "7d" },
        " deposit ",
        "2027-01-12",
      ),
    ).toBe("category=CATERING&eventId=none&from=2027-01-06&to=2027-01-12&search=deposit");
  });

  it("shows shares of the total", () => {
    expect(shareOf(60, 175)).toBe("34%");
    expect(shareOf(1, 1000)).toBe("<1%");
    expect(shareOf(0, 0)).toBe("0%");
  });
});
