// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PublicInvitation } from "@/modules/guests/schemas";

import { InvitationView } from "./invitation-view";
import { dateRange, eventWhen } from "./invite-format";

vi.mock("next/image", () => ({
  default: ({ alt }: { alt: string }) => <span role="img" aria-label={alt} />,
}));

const IST = "Asia/Kolkata";
const invitation = (fields: Partial<PublicInvitation["guest"]> = {}): PublicInvitation => ({
  guest: {
    name: "Rohan Malhotra",
    maxGuests: 2,
    rsvpStatus: "PENDING",
    attendingCount: null,
    rsvpMessage: null,
    ...fields,
  },
  wedding: {
    brideName: "Princi",
    groomName: "Akshay",
    weddingDate: "2027-02-14",
    timeZone: IST,
    title: null,
    welcomeMessage: "Come dance with us!",
    location: "Dehradun",
    rsvpBy: "2027-01-20",
  },
  events: [
    {
      name: "Sangeet",
      type: "SANGEET",
      startsAt: "2027-02-13T13:30:00.000Z",
      endsAt: null,
      venueName: "Courtyard Lawn",
      address: "Hotel Pacific",
      dressCode: "Festive Indian",
      description: null,
    },
    {
      name: "Wedding",
      type: "WEDDING",
      startsAt: "2027-02-14T05:30:00.000Z",
      endsAt: null,
      venueName: null,
      address: null,
      dressCode: null,
      description: null,
    },
  ],
  version: 0,
});

const json = (body: unknown, status = 200) =>
  Promise.resolve(
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }),
  );

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
  Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("invitation helpers", () => {
  it("formats event times and the date range in the wedding's time zone", () => {
    expect(eventWhen("2027-02-13T13:30:00.000Z", IST)).toBe("Saturday, 13 Feb 2027 · 7:00 PM");
    expect(dateRange("2027-02-14", invitation().events, IST)).toBe("13 – 14 February 2027");
    expect(dateRange("2027-02-14", [], IST)).toBe("14 February 2027");
  });
});

describe("InvitationView", () => {
  it("shows the couple, the guest's events and a reply covering all of them", () => {
    render(<InvitationView token="tok" invitation={invitation()} />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Akshay & Princi");
    expect(screen.getByText("13 – 14 February 2027 · Dehradun")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Namaste, Rohan Malhotra" })).toBeInTheDocument();
    expect(screen.getByText(/up to 2 guests/)).toBeInTheDocument();
    expect(screen.getByText("Come dance with us!")).toBeInTheDocument();
    expect(screen.getByText("Saturday, 13 Feb 2027 · 7:00 PM")).toBeInTheDocument();
    expect(screen.getByText("Festive Indian")).toBeInTheDocument();
    expect(
      screen.getByText(
        /One reply covers all two of your invited events\. Please respond by 20 Jan 2027\./,
      ),
    ).toBeInTheDocument();
  });

  it("sends an accept with the count and message, then thanks the guest", async () => {
    vi.mocked(fetch).mockImplementation(() =>
      json({
        data: { status: "ATTENDING", attendingCount: 1, message: "See you!", updatedAt: "x" },
      }),
    );
    render(<InvitationView token="tok" invitation={invitation()} />);
    expect(screen.getByRole("button", { name: "More" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Fewer" }));
    fireEvent.change(screen.getByLabelText("Message for Akshay & Princi (optional)"), {
      target: { value: "See you!" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send RSVP" }));
    expect(await screen.findByRole("heading", { name: "Thank you, Rohan!" })).toBeInTheDocument();
    const [url, init] = vi.mocked(fetch).mock.calls[0];
    expect(url).toBe("/api/public/invitations/tok/rsvp");
    expect(JSON.parse(String(init!.body))).toEqual({
      status: "ATTENDING",
      attendingCount: 1,
      message: "See you!",
    });
    expect(screen.getByRole("status")).toHaveTextContent("Attending · 1 guest");
  });

  it("lets a guest who replied change it to a decline", async () => {
    vi.mocked(fetch).mockImplementation(() =>
      json({ data: { status: "NOT_ATTENDING", attendingCount: 0, message: null, updatedAt: "x" } }),
    );
    render(
      <InvitationView
        token="tok"
        invitation={invitation({ rsvpStatus: "ATTENDING", attendingCount: 2 })}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Attending · 2 guests");
    fireEvent.click(screen.getByRole("button", { name: "Change reply" }));
    fireEvent.click(screen.getByRole("radio", { name: "Regretfully decline" }));
    expect(screen.queryByText("How many are coming?")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Update RSVP" }));
    expect(
      await screen.findByRole("heading", { name: "We'll miss you, Rohan." }),
    ).toBeInTheDocument();
    expect(JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]!.body))).toEqual({
      status: "NOT_ATTENDING",
      attendingCount: 0,
    });
  });

  it("keeps the choices and adapts when the party size changed", async () => {
    vi.mocked(fetch).mockImplementation(() =>
      json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: "x",
            details: {
              attendingCount: "Your invitation is now for up to 1 person. Please choose again.",
            },
          },
        },
        400,
      ),
    );
    render(<InvitationView token="tok" invitation={invitation()} />);
    fireEvent.click(screen.getByRole("button", { name: "Send RSVP" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("up to 1 person");
    const form = screen.getByRole("radiogroup").closest("form")!;
    expect(within(form).getByText("Up to 1 guest on your invitation")).toBeInTheDocument();
    expect(within(form).getByRole("radio", { name: "Joyfully accept" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  it("explains when the couple hasn't chosen events yet", () => {
    render(<InvitationView token="tok" invitation={{ ...invitation(), events: [] }} />);
    expect(screen.getByText(/still finalising the celebrations/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send RSVP" })).toBeInTheDocument();
  });
});
