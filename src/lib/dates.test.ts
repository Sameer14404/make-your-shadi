import { describe, expect, it } from "vitest";

import {
  countdownLabel,
  daysBetween,
  formatWeddingDate,
  isDateOnly,
  isValidTimeZone,
  todayInTimeZone,
} from "./dates";

describe("wedding dates", () => {
  it("accepts only real YYYY-MM-DD dates", () => {
    expect(isDateOnly("2027-02-14")).toBe(true);
    expect(isDateOnly("2028-02-29")).toBe(true);
    expect(isDateOnly("2027-02-29")).toBe(false);
    expect(isDateOnly("2027-13-01")).toBe(false);
    expect(isDateOnly("14/02/2027")).toBe(false);
    expect(isDateOnly("2027-2-14")).toBe(false);
  });

  it("knows today in the wedding's time zone, not the server's", () => {
    // 20:00 UTC on 31 Dec is already 1 Jan in India.
    const now = new Date("2026-12-31T20:00:00Z");
    expect(todayInTimeZone("Asia/Kolkata", now)).toBe("2027-01-01");
    expect(todayInTimeZone("America/New_York", now)).toBe("2026-12-31");
  });

  it("validates time zones", () => {
    expect(isValidTimeZone("Asia/Kolkata")).toBe(true);
    expect(isValidTimeZone("Mars/Base")).toBe(false);
  });

  it("counts days and formats the countdown", () => {
    expect(daysBetween("2027-01-03", "2027-02-14")).toBe(42);
    expect(daysBetween("2027-03-26", "2027-03-29")).toBe(3);
    expect(countdownLabel("2027-02-14", "2027-01-03")).toBe("42 days to go");
    expect(countdownLabel("2027-02-14", "2027-02-13")).toBe("1 day to go");
    expect(countdownLabel("2027-02-14", "2027-02-14")).toBe("Today's the day");
  });

  it("formats dates like the design", () => {
    expect(formatWeddingDate("2027-02-14")).toBe("14 February 2027");
  });
});
