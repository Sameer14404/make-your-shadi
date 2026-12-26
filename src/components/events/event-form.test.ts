import { describe, expect, it } from "vitest";

import type { EventView } from "@/modules/events/schemas";

import {
  createPayload,
  emptyEventForm,
  eventWarnings,
  formErrorsFromServer,
  formFromEvent,
  isDirty,
  patchPayload,
  validateEventForm,
  withType,
} from "./event-form";
import { groupByDay, matchesSearch, timeRange } from "./event-format";

const IST = "Asia/Kolkata";

const event: EventView = {
  id: "e1",
  name: "Sangeet Night",
  type: "SANGEET",
  startsAt: "2027-02-13T13:30:00.000Z", // 7:00 PM IST
  endsAt: "2027-02-13T18:00:00.000Z", // 11:30 PM IST
  venueName: "Grand Ballroom",
  address: null,
  description: null,
  dressCode: "Festive glam",
  theme: "Lavender Night",
  archivedAt: null,
  version: 0,
};

describe("event form", () => {
  it("fills the name from the type until the person types their own", () => {
    let values = withType(emptyEventForm(), "HALDI");
    expect(values.name).toBe("Haldi");
    values = withType(values, "SANGEET");
    expect(values.name).toBe("Sangeet");
    values = withType({ ...values, name: "Ladies' sangeet" }, "COCKTAIL");
    expect(values.name).toBe("Ladies' sangeet");
    expect(withType(emptyEventForm("HALDI"), "CUSTOM").name).toBe("");
  });

  it("validates the required fields and the end time", () => {
    expect(validateEventForm(emptyEventForm())).toEqual({
      name: "Enter the event name",
      date: "Choose the date",
      startTime: "Choose the start time",
    });
    const values = {
      ...emptyEventForm("HALDI", "2027-02-12"),
      startTime: "11:00",
      endTime: "10:00",
    };
    expect(validateEventForm(values)).toEqual({ endTime: "End time must be after the start time" });
    expect(validateEventForm({ ...values, endTime: "" })).toEqual({});
  });

  it("warns, without blocking, about a date after the wedding and a missing venue", () => {
    const values = { ...emptyEventForm("RECEPTION", "2027-02-15"), startTime: "19:00" };
    expect(eventWarnings(values, "2027-02-14")).toEqual({
      date: "This date is after your wedding date (14 Feb 2027).",
      venue: "No venue yet. You can add it later.",
    });
    expect(
      eventWarnings({ ...values, date: "2027-02-14", venueName: "Lawn" }, "2027-02-14"),
    ).toEqual({});
  });

  it("converts wedding-time inputs to UTC for the API", () => {
    const values = {
      ...emptyEventForm("HALDI", "2027-02-12"),
      startTime: "10:00",
      endTime: "13:00",
      venueName: " Lawn ",
    };
    expect(createPayload(values, IST)).toEqual({
      name: "Haldi",
      type: "HALDI",
      startsAt: "2027-02-12T04:30:00.000Z",
      endsAt: "2027-02-12T07:30:00.000Z",
      venueName: "Lawn",
    });
  });

  it("sends only what changed when editing, clearing with empty values", () => {
    const initial = formFromEvent(event, IST);
    expect(initial).toMatchObject({ date: "2027-02-13", startTime: "19:00", endTime: "23:30" });
    expect(isDirty(initial, initial)).toBe(false);
    const edited = { ...initial, dressCode: "", endTime: "", startTime: "18:30" };
    expect(isDirty(initial, edited)).toBe(true);
    expect(patchPayload(initial, edited, IST)).toEqual({
      dressCode: "",
      startsAt: "2027-02-13T13:00:00.000Z",
      endsAt: null,
    });
  });

  it("moves an end past midnight along with the start", () => {
    // 7:00 PM 13 Feb – 1:00 AM 14 Feb IST: End time is blank in the form.
    const overnight = { ...event, endsAt: "2027-02-13T19:30:00.000Z" };
    const initial = formFromEvent(overnight, IST);
    expect(initial.endTime).toBe("");
    expect(patchPayload(initial, { ...initial, date: "2027-02-14" }, IST, overnight)).toEqual({
      startsAt: "2027-02-14T13:30:00.000Z",
      endsAt: "2027-02-14T19:30:00.000Z",
    });
    // Untouched times leave the stored end alone.
    expect(patchPayload(initial, { ...initial, dressCode: "" }, IST, overnight)).toEqual({
      dressCode: "",
    });
  });

  it("puts server messages under the matching inputs", () => {
    expect(formErrorsFromServer({ endsAt: "Too early", name: "Too long", weddingId: "x" })).toEqual(
      {
        endTime: "Too early",
        name: "Too long",
      },
    );
  });
});

describe("event display", () => {
  it("shows times in the wedding's zone, past midnight too", () => {
    expect(timeRange(event, IST)).toBe("7:00 PM – 11:30 PM");
    expect(timeRange({ ...event, endsAt: "2027-02-13T20:30:00.000Z" }, IST)).toBe(
      "7:00 PM – 2:00 AM (14 Feb)",
    );
    expect(timeRange({ ...event, endsAt: null }, IST)).toBe("7:00 PM onwards");
  });

  it("groups by the local day, not the UTC day", () => {
    const early = { ...event, id: "e2", startsAt: "2027-02-12T20:30:00.000Z" }; // 2 AM, 13 Feb IST
    const groups = groupByDay([event, early], IST);
    expect(groups).toHaveLength(1);
    expect(groups[0].events.map((e) => e.id)).toEqual(["e2", "e1"]);
  });

  it("searches names, types, venues, dress codes and themes", () => {
    expect(matchesSearch(event, "ballroom")).toBe(true);
    expect(matchesSearch(event, "LAVENDER")).toBe(true);
    expect(matchesSearch(event, "sangeet")).toBe(true);
    expect(matchesSearch(event, "haldi")).toBe(false);
    expect(matchesSearch(event, "  ")).toBe(true);
  });
});
