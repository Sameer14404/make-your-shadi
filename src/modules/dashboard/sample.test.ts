import { describe, expect, it } from "vitest";

import { addDays, sampleDashboard } from "./sample";

describe("sampleDashboard", () => {
  const sample = sampleDashboard({
    weddingDate: "2027-02-14",
    today: "2026-12-26",
    brideName: "Princi Rawat",
    groomName: "Akshay Saini",
  });

  it("places sample ceremonies around the real wedding date", () => {
    expect(sample.upcomingEvents.map((e) => e.date)).toEqual([
      "2027-02-12",
      "2027-02-13",
      "2027-02-14",
      "2027-02-15",
    ]);
  });

  it("dates sample tasks and payments after today, assigned to the couple", () => {
    for (const task of sample.upcomingTasks) expect(task.dueDate! > "2026-12-26").toBe(true);
    for (const p of sample.upcomingPayments) expect(p.dueDate > "2026-12-26").toBe(true);
    expect(new Set(sample.upcomingTasks.map((t) => t.assigneeName))).toEqual(
      new Set(["Princi", "Akshay"]),
    );
  });

  it("keeps money in integer paise and ids marked as samples", () => {
    expect(Number.isInteger(sample.summary.totalExpensePaise)).toBe(true);
    for (const p of sample.upcomingPayments) expect(Number.isInteger(p.amountPaise)).toBe(true);
    for (const e of sample.upcomingEvents) expect(e.id).toMatch(/^sample-/);
  });
});

describe("addDays", () => {
  it("crosses months and years", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });
});
