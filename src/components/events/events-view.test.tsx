// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { EventView } from "@/modules/events/schemas";

import { EventsView } from "./events-view";

const router = { replace: vi.fn(), refresh: vi.fn(), push: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/events" }));

const IST = "Asia/Kolkata";
const base: Omit<EventView, "id" | "name" | "startsAt"> = {
  type: null,
  endsAt: null,
  venueName: null,
  address: null,
  description: null,
  dressCode: null,
  theme: null,
  archivedAt: null,
  version: 0,
};
const haldi: EventView = {
  ...base,
  id: "a".repeat(24),
  name: "Haldi Ceremony",
  type: "HALDI",
  startsAt: "2027-02-12T04:30:00.000Z",
  endsAt: "2027-02-12T07:30:00.000Z",
  venueName: "Lawn Courtyard",
};
const wedding: EventView = {
  ...base,
  id: "b".repeat(24),
  name: "Pheras",
  type: "WEDDING",
  startsAt: "2027-02-14T11:00:00.000Z",
};
const roka: EventView = {
  ...base,
  id: "c".repeat(24),
  name: "Roka",
  type: "ROKA",
  startsAt: "2027-01-01T06:00:00.000Z",
  archivedAt: "2026-12-01T00:00:00.000Z",
};

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const show = (events: EventView[]) =>
  render(<EventsView initialEvents={events} timeZone={IST} weddingDate="2027-02-14" />);

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
  Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("EventsView", () => {
  it("groups active events by day, marks the wedding day and hides archived ones", () => {
    show([haldi, wedding, roka]);
    expect(screen.getByText(/Times shown in IST \(UTC\+5:30\)/)).toBeInTheDocument();
    const days = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(days[0]).toContain("Friday, 12 Feb 2027");
    expect(days[1]).toContain("Sunday, 14 Feb 2027");
    expect(days[1]).toContain("Wedding day");
    expect(screen.getByText("10:00 AM – 1:00 PM")).toBeInTheDocument();
    expect(screen.queryByText("Roka")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("switch"));
    expect(screen.getByRole("article", { name: "Roka" })).toHaveTextContent("Archived · Read-only");
    expect(
      within(screen.getByRole("article", { name: "Roka" })).queryByRole("button"),
    ).not.toBeInTheDocument();
  });

  it("filters as you type", () => {
    show([haldi, wedding]);
    fireEvent.change(screen.getByRole("searchbox", { name: "Search events" }), {
      target: { value: "courtyard" },
    });
    expect(screen.getByText("Haldi Ceremony")).toBeInTheDocument();
    expect(screen.queryByText("Pheras")).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "mehendi" } });
    expect(screen.getByText(/No events match/)).toBeInTheDocument();
  });

  it("starts empty with presets that open a prefilled form", () => {
    show([]);
    expect(screen.getByRole("heading", { name: "No events planned yet" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Sangeet" }));
    const dialog = screen.getByRole("dialog", { name: "Add event" });
    expect(within(dialog).getByLabelText("Event name")).toHaveValue("Sangeet");
    expect(within(dialog).getByRole("radio", { name: "Sangeet" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  it("checks the form before saving, then adds the event", async () => {
    const created: EventView = { ...wedding, id: "d".repeat(24), name: "Mehendi", type: "MEHENDI" };
    vi.mocked(fetch).mockResolvedValue(json(201, { data: created }));
    show([haldi]);
    fireEvent.click(screen.getByRole("button", { name: "Add event" }));
    const dialog = screen.getByRole("dialog", { name: "Add event" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save event" }));
    expect(within(dialog).getByText("Enter the event name")).toBeInTheDocument();
    expect(within(dialog).getByText("No venue yet. You can add it later.")).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole("radio", { name: "Mehendi" }));
    fireEvent.change(within(dialog).getByLabelText("Date"), { target: { value: "2027-02-15" } });
    expect(
      within(dialog).getByText("This date is after your wedding date (14 Feb 2027)."),
    ).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText("Start time"), { target: { value: "16:30" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save event" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    const [url, init] = vi.mocked(fetch).mock.calls[0];
    expect(url).toBe("/api/events");
    expect(JSON.parse(String(init!.body))).toEqual({
      name: "Mehendi",
      type: "MEHENDI",
      startsAt: "2027-02-15T11:00:00.000Z",
    });
    expect(screen.getByText("Mehendi added")).toBeInTheDocument();
    expect(screen.getByRole("article", { name: "Mehendi" })).toBeInTheDocument();
  });

  it("asks before throwing away unsaved changes", () => {
    show([haldi]);
    fireEvent.click(screen.getByRole("button", { name: "Actions for Haldi Ceremony" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Edit" }));
    const panel = screen.getByRole("dialog", { name: /Edit event/ });
    expect(within(panel).getByLabelText("Start time")).toHaveValue("10:00");
    fireEvent.change(within(panel).getByLabelText("Dress code"), { target: { value: "Yellow" } });
    fireEvent.click(within(panel).getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("dialog", { name: "Discard your changes?" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("explains an edit that clashed with someone else's", async () => {
    vi.mocked(fetch).mockResolvedValue(json(409, { error: { code: "CONFLICT", message: "x" } }));
    show([haldi]);
    fireEvent.click(screen.getByRole("button", { name: "Actions for Haldi Ceremony" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Edit" }));
    const panel = screen.getByRole("dialog", { name: /Edit event/ });
    fireEvent.change(within(panel).getByLabelText("Event name"), { target: { value: "Haldi" } });
    fireEvent.click(within(panel).getByRole("button", { name: "Save event" }));
    expect(await within(panel).findByText(/Someone else changed this event/)).toBeInTheDocument();
  });

  it("archives after confirming", async () => {
    vi.mocked(fetch).mockResolvedValue(
      json(200, { data: { ...haldi, archivedAt: "2026-12-26T00:00:00Z" } }),
    );
    show([haldi, wedding]);
    fireEvent.click(screen.getByRole("button", { name: "Actions for Haldi Ceremony" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Archive" }));
    const confirm = screen.getByRole("dialog", { name: "Archive Haldi Ceremony?" });
    fireEvent.click(within(confirm).getByRole("button", { name: "Archive event" }));
    expect(await screen.findByText("Haldi Ceremony was archived")).toBeInTheDocument();
    expect(vi.mocked(fetch).mock.calls[0][0]).toBe(`/api/events/${haldi.id}`);
    expect(vi.mocked(fetch).mock.calls[0][1]!.method).toBe("DELETE");
    expect(screen.queryByRole("article", { name: "Haldi Ceremony" })).not.toBeInTheDocument();
    expect(screen.getByRole("switch")).toBeInTheDocument();
  });
});
