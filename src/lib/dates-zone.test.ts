import { describe, expect, it } from "vitest";

import { timeZoneLabel, timeZoneOffsetMinutes, utcToZoned, zonedToUtc } from "./dates";

describe("time zone helpers", () => {
  it("turns an Indian wall-clock time into UTC and back", () => {
    const instant = zonedToUtc("2027-02-12", "11:00", "Asia/Kolkata");
    expect(instant.toISOString()).toBe("2027-02-12T05:30:00.000Z");
    expect(utcToZoned(instant, "Asia/Kolkata")).toEqual({ date: "2027-02-12", time: "11:00" });
  });

  it("keeps the local date when UTC is still the day before", () => {
    const instant = zonedToUtc("2027-02-12", "02:00", "Asia/Kolkata");
    expect(instant.toISOString()).toBe("2027-02-11T20:30:00.000Z");
    expect(utcToZoned(instant.toISOString(), "Asia/Kolkata").date).toBe("2027-02-12");
  });

  it("handles daylight saving time zones", () => {
    // London is UTC+1 in July, UTC+0 in January.
    expect(zonedToUtc("2027-07-10", "18:00", "Europe/London").toISOString()).toBe(
      "2027-07-10T17:00:00.000Z",
    );
    expect(zonedToUtc("2027-01-10", "18:00", "Europe/London").toISOString()).toBe(
      "2027-01-10T18:00:00.000Z",
    );
    expect(timeZoneOffsetMinutes("America/New_York", new Date("2027-07-01T12:00:00Z"))).toBe(-240);
  });

  it("labels the wedding's time zone", () => {
    expect(timeZoneLabel("Asia/Kolkata")).toBe("IST (UTC+5:30)");
    expect(timeZoneLabel("UTC")).toMatch(/UTC\+0/);
  });
});
