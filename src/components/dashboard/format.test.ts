import { describe, expect, it } from "vitest";

import { clockTime, countdownText, dueLabel, longDate, percent, shortDate } from "./format";

describe("dashboard formatting", () => {
  it("writes the countdown for before, on and after the day", () => {
    expect(countdownText("2027-02-14", "2026-12-26")).toBe("50 days to go");
    expect(countdownText("2027-02-14", "2027-02-13")).toBe("1 day to go");
    expect(countdownText("2027-02-14", "2027-02-14")).toBe("Today's the day!");
    expect(countdownText("2027-02-14", "2027-02-26")).toBe("Married 12 days ago");
  });

  it("formats dates without shifting the day", () => {
    expect(longDate("2027-02-14")).toBe("Sunday, 14 February 2027");
    expect(shortDate("2027-02-14")).toBe("14 Feb");
  });

  it("formats times and due dates", () => {
    expect(clockTime("00:05")).toBe("12:05 AM");
    expect(clockTime("19:30")).toBe("7:30 PM");
    expect(dueLabel("2026-12-26", "2026-12-26")).toBe("due today");
    expect(dueLabel("2026-12-27", "2026-12-26")).toBe("due tomorrow");
    expect(dueLabel("2026-12-31", "2026-12-26")).toBe("due in 5 days");
    expect(dueLabel("2026-12-24", "2026-12-26")).toBe("overdue by 2 days");
  });

  it("keeps progress between 0 and 100", () => {
    expect(percent(32, 48)).toBe(67);
    expect(percent(5, 0)).toBe(0);
    expect(percent(9, 4)).toBe(100);
  });
});
