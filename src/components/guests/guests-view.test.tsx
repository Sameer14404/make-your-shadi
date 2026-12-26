// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { GuestEmailSummary } from "@/modules/guest-emails/schemas";
import type { GuestView, RsvpSummary } from "@/modules/guests/schemas";

import {
  formFromGuest,
  partyText,
  patchGuestPayload,
  validateGuestForm,
  whatsappMessage,
  whatsappUrl,
} from "./guest-format";
import { GuestsView, guestsQuery, pageList } from "./guests-view";

const router = { replace: vi.fn(), refresh: vi.fn(), push: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/guests" }));

const IST = "Asia/Kolkata";
const sangeet = { id: "a".repeat(24), name: "Sangeet", startsAt: "2027-02-13T13:30:00.000Z" };
const wedding = { id: "b".repeat(24), name: "Wedding", startsAt: "2027-02-14T05:30:00.000Z" };

const guest = (fields: Partial<GuestView>): GuestView => ({
  id: "c".repeat(24),
  name: "Rohan Malhotra",
  email: "rohan.m@gmail.com",
  phone: "+91 98110 44210",
  side: "GROOM",
  maxGuests: 2,
  invitedEvents: [{ ...sangeet, archivedAt: null }],
  notes: null,
  rsvpStatus: "PENDING",
  attendingCount: null,
  rsvpMessage: null,
  rsvpUpdatedAt: null,
  invitationSentAt: null,
  lastReminderSentAt: null,
  reminderCount: 0,
  emailFailedAt: null,
  createdAt: "2027-01-01T00:00:00.000Z",
  version: 0,
  ...fields,
});
const rohan = guest({ rsvpStatus: "ATTENDING", attendingCount: 2, rsvpMessage: "Excited!" });
const ananya = guest({
  id: "d".repeat(24),
  name: "Ananya & Vikram Joshi",
  side: "BRIDE",
  maxGuests: 3,
  phone: null,
  invitedEvents: [
    { ...sangeet, archivedAt: null },
    { ...wedding, archivedAt: null },
  ],
});

const summary: RsvpSummary = {
  totalGuests: 2,
  pendingInvitations: 1,
  attendingInvitations: 1,
  notAttendingInvitations: 0,
  totalPeopleAttending: 2,
  totalPeopleInvited: 5,
};
const pageOf = (guests: GuestView[], total = guests.length, page = 1) => ({
  data: guests,
  pagination: { page, limit: 20, total, totalPages: Math.max(1, Math.ceil(total / 20)) },
});

const json = (body: unknown, status = 200) =>
  Promise.resolve(
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }),
  );

function show(
  guests: GuestView[] = [ananya, rohan],
  extra: { total?: number; summary?: RsvpSummary } = {},
) {
  render(
    <GuestsView
      initialPage={pageOf(guests, extra.total)}
      initialSummary={extra.summary ?? summary}
      events={[sangeet, wedding]}
      timeZone={IST}
      wedding={{
        groomName: "Akshay",
        brideName: "Princi",
        weddingDate: "2027-02-14",
        city: "Dehradun",
      }}
    />,
  );
}

const fetchMock = () => vi.mocked(fetch);

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
  Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("guest helpers", () => {
  it("formats party size, pages and the WhatsApp link", () => {
    expect(partyText(rohan)).toBe("2 of 2");
    expect(partyText(ananya)).toBe("3 invited");
    expect(pageList(1, 8)).toEqual([1, 2, 3, 4, "gap", 8]);
    expect(pageList(5, 8)).toEqual([1, "gap", 4, 5, 6, 7, 8]);
    expect(pageList(5, 12)).toEqual([1, "gap", 4, 5, 6, "gap", 12]);
    expect(pageList(2, 3)).toEqual([1, 2, 3]);
    const message = whatsappMessage({
      guestName: "Rohan Malhotra",
      groomName: "Akshay",
      brideName: "Princi",
      weddingDate: "2027-02-14",
      city: "Dehradun",
      url: "http://localhost:3000/invite/abc",
    });
    expect(message).toBe(
      "Namaste Rohan! Akshay & Princi would love to celebrate their wedding with you in Dehradun (14 Feb 2027). View your personal invitation and RSVP here: http://localhost:3000/invite/abc",
    );
    expect(whatsappUrl("+91 98110 44210", "hi there")).toBe(
      "https://wa.me/919811044210?text=hi%20there",
    );
    // Without a country code we don't guess one.
    expect(whatsappUrl("98110 44210", "hi")).toBe("https://wa.me/?text=hi");
    expect(guestsQuery(" sharma ", { rsvpStatus: "PENDING", eventId: "", side: "BRIDE" }, 2)).toBe(
      "/api/guests?page=2&limit=20&search=sharma&rsvpStatus=PENDING&side=BRIDE",
    );
  });

  it("validates the form like the API and sends only changes", () => {
    const empty = { ...formFromGuest(rohan), name: " ", email: "rohan.malhotra", maxGuests: 1 };
    expect(validateGuestForm(empty, 2)).toEqual({
      name: "Please enter a guest or family name.",
      email: "Enter a valid email address.",
      maxGuests: "They've said 2 are coming, so the party can't be smaller than 2.",
    });
    const initial = formFromGuest(rohan);
    expect(
      patchGuestPayload(initial, { ...initial, phone: "", side: "", invitedEventIds: [] }),
    ).toEqual({
      phone: "",
      side: null,
      invitedEventIds: [],
    });
    expect(patchGuestPayload(initial, { ...initial })).toEqual({});
  });
});

describe("GuestsView", () => {
  it("shows the summary and each guest's side, party, events and reply", () => {
    show();
    const summaryRegion = screen.getByRole("region", { name: "RSVP summary" });
    expect(summaryRegion).toHaveTextContent(/Total invited.*5.*2 invites/);
    expect(summaryRegion).toHaveTextContent("Attending");
    const rows = within(screen.getByRole("list", { name: "Guests" })).getAllByRole("listitem");
    expect(rows[0]).toHaveTextContent("Ananya & Vikram Joshi");
    expect(rows[0]).toHaveTextContent("Bride's side");
    expect(rows[0]).toHaveTextContent("3 invited");
    expect(rows[0]).toHaveTextContent("All 2 events");
    expect(rows[0]).toHaveTextContent("Pending");
    expect(rows[1]).toHaveTextContent("+91 98110 44210 · rohan.m@gmail.com");
    expect(rows[1]).toHaveTextContent("Attending · 2");
    expect(screen.getByText("Showing 1–2 of 2")).toBeInTheDocument();
  });

  it("shows the empty state for a new list", () => {
    show([], { summary: { ...summary, totalGuests: 0 } });
    expect(screen.getByRole("heading", { name: "No guests yet" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add your first guest" }));
    expect(screen.getByRole("dialog", { name: "Add guest" })).toBeInTheDocument();
  });

  it("asks the server for filtered pages", async () => {
    fetchMock().mockImplementation((url) =>
      String(url).startsWith("/api/guests/rsvp-summary")
        ? json({ data: summary })
        : json(pageOf([], 0)),
    );
    show([ananya, rohan], { total: 45 });
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() =>
      expect(fetchMock()).toHaveBeenCalledWith("/api/guests?page=2&limit=20", expect.anything()),
    );
    fireEvent.click(screen.getByRole("button", { name: /^Filter by RSVP:/ }));
    fireEvent.click(screen.getByRole("option", { name: "Declined" }));
    await waitFor(() =>
      expect(fetchMock()).toHaveBeenCalledWith(
        "/api/guests?page=1&limit=20&rsvpStatus=NOT_ATTENDING",
        expect.anything(),
      ),
    );
    expect(await screen.findByText("No guests match your filters")).toBeInTheDocument();
    expect(screen.getByText(/Nothing matched Declined RSVP\./)).toBeInTheDocument();
  });

  it("adds a guest and reloads the list", async () => {
    fetchMock().mockImplementation((url, init) => {
      if (url === "/api/guests" && init?.method === "POST") return json({ data: ananya }, 201);
      if (String(url).startsWith("/api/guests/rsvp-summary")) return json({ data: summary });
      return json(pageOf([ananya, rohan]));
    });
    show([rohan], { summary: { ...summary, totalGuests: 1 } });
    fireEvent.click(screen.getByRole("button", { name: "Add guest" }));
    const panel = screen.getByRole("dialog", { name: "Add guest" });
    fireEvent.click(within(panel).getByRole("button", { name: "Save guest" }));
    expect(within(panel).getByText("Please enter a guest or family name.")).toBeInTheDocument();

    fireEvent.change(within(panel).getByLabelText("Guest or family name"), {
      target: { value: "Ananya & Vikram Joshi" },
    });
    fireEvent.click(within(panel).getByRole("radio", { name: "Bride's side" }));
    fireEvent.click(within(panel).getByRole("button", { name: "More" }));
    fireEvent.click(within(panel).getByRole("button", { name: "More" }));
    fireEvent.click(within(panel).getByRole("button", { name: "Select all" }));
    fireEvent.click(within(panel).getByRole("button", { name: "Save guest" }));

    await screen.findByText("Ananya & Vikram Joshi added");
    const post = fetchMock().mock.calls.find(([, init]) => init?.method === "POST")!;
    expect(JSON.parse(String(post[1]!.body))).toEqual({
      name: "Ananya & Vikram Joshi",
      side: "BRIDE",
      maxGuests: 3,
      invitedEventIds: [sangeet.id, wedding.id],
    });
    await waitFor(() => expect(screen.getAllByRole("listitem")).toHaveLength(2));
  });

  it("shows the guest's reply when editing and reloads after a clash", async () => {
    const theirs = guest({ ...rohan, name: "Rohan M.", version: 3 });
    fetchMock().mockImplementation((url, init) => {
      if (init?.method === "PATCH") {
        return json(
          { error: { code: "CONFLICT", message: "Someone else changed this guest." } },
          409,
        );
      }
      return json({ data: theirs });
    });
    show([rohan]);
    fireEvent.click(screen.getByRole("button", { name: "Edit Rohan Malhotra" }));
    const panel = screen.getByRole("dialog", { name: "Edit guest" });
    expect(panel).toHaveTextContent("Attending · 2 of 2");
    expect(panel).toHaveTextContent("“Excited!”");
    fireEvent.change(within(panel).getByLabelText("Private notes (optional)"), {
      target: { value: "Vegetarian" },
    });
    fireEvent.click(within(panel).getByRole("button", { name: "Save guest" }));
    expect(await within(panel).findByText("Someone else updated this guest.")).toBeInTheDocument();
    const patch = fetchMock().mock.calls.find(([, init]) => init?.method === "PATCH")!;
    expect(JSON.parse(String(patch[1]!.body))).toEqual({ notes: "Vegetarian", version: 0 });
    fireEvent.click(within(panel).getByRole("button", { name: "Reload latest version" }));
    await waitFor(() =>
      expect(within(panel).getByLabelText("Guest or family name")).toHaveValue("Rohan M."),
    );
  });

  it("copies an invitation link and shares on WhatsApp", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    fetchMock().mockImplementation(() =>
      json({ data: { url: "http://localhost:3000/invite/tok" } }),
    );
    show([rohan]);
    fireEvent.click(screen.getByRole("button", { name: "Copy link for Rohan Malhotra" }));
    expect(await screen.findByText("Invitation link copied")).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith("http://localhost:3000/invite/tok");

    fireEvent.click(screen.getByRole("button", { name: "Share on WhatsApp with Rohan Malhotra" }));
    const dialog = screen.getByRole("dialog", { name: "Share invitation with Rohan Malhotra" });
    const open = await within(dialog).findByRole("link", { name: "Open WhatsApp" });
    expect(open.getAttribute("href")).toMatch(
      /^https:\/\/wa\.me\/919811044210\?text=Namaste%20Rohan!/,
    );
    expect(dialog).toHaveTextContent("Invited to Sangeet · Up to 2 guests");
  });

  it("removes a guest after asking", async () => {
    fetchMock().mockImplementation((url, init) => {
      if (init?.method === "DELETE") return json({ success: true });
      if (String(url).startsWith("/api/guests/rsvp-summary")) return json({ data: summary });
      return json(pageOf([ananya]));
    });
    show([ananya, rohan]);
    fireEvent.click(screen.getByRole("button", { name: "Edit Rohan Malhotra" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    const confirm = screen.getByRole("dialog", { name: "Remove Rohan Malhotra?" });
    expect(confirm).toHaveTextContent("their RSVP reply (2 attending) will be removed");
    fireEvent.click(within(confirm).getByRole("button", { name: "Remove guest" }));
    expect(await screen.findByText("Rohan Malhotra removed")).toBeInTheDocument();
    expect(fetchMock()).toHaveBeenCalledWith(
      `/api/guests/${rohan.id}`,
      expect.objectContaining({ method: "DELETE" }),
    );
  });

  it("shows each guest's invitation email status", () => {
    show([
      guest({ id: "1".repeat(24), name: "Kabir Singh", email: null }),
      guest({ id: "2".repeat(24), name: "Vikram Rao" }),
      guest({
        id: "3".repeat(24),
        name: "Ananya Iyer",
        invitationSentAt: "2027-02-02T06:00:00.000Z",
        lastReminderSentAt: "2027-02-09T06:00:00.000Z",
        reminderCount: 1,
      }),
      guest({
        id: "4".repeat(24),
        name: "Sana Qureshi",
        emailFailedAt: "2027-02-03T06:00:00.000Z",
      }),
    ]);
    const rows = within(screen.getByRole("list", { name: "Guests" })).getAllByRole("listitem");
    expect(rows[0]).toHaveTextContent("No email");
    expect(rows[1]).toHaveTextContent("Not sent");
    expect(rows[2]).toHaveTextContent("Emailed 2 Feb");
    expect(rows[2]).toHaveTextContent("Reminded 9 Feb · 1×");
    expect(rows[3]).toHaveTextContent("Failed — retry");
  });

  it("emails everyone not yet invited with a personal note", async () => {
    const emails: GuestEmailSummary = {
      totalGuests: 2,
      emailed: 0,
      notSent: 2,
      noEmail: 0,
      pending: 2,
      pendingWithEmail: 2,
      remindedRecently: 0,
      dailyLimitReached: false,
    };
    fetchMock().mockImplementation((url, init) => {
      const path = String(url);
      if (path === "/api/guests/actions/send-invitations" && init?.method === "POST") {
        return json(
          {
            data: {
              batchId: "e".repeat(24),
              jobsCreated: 2,
              skippedNoEmail: 0,
              skippedRecentlyReminded: 0,
            },
          },
          201,
        );
      }
      if (path === "/api/guests/email-summary") return json({ data: emails });
      if (path === "/api/email-batches/latest") return json({ data: null });
      if (path.startsWith("/api/guests/rsvp-summary")) return json({ data: summary });
      return json(pageOf([ananya, rohan]));
    });
    show();
    expect(await screen.findByText("Invitations emailed: 0 of 2")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Send invitations" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Email everyone not yet invited/ }));
    const dialog = screen.getByRole("dialog", { name: "Email invitations" });
    expect(within(dialog).getByRole("radio", { name: /Selected guests/ })).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText(/Personal note/), {
      target: { value: "See you soon!" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Send 2 emails" }));
    expect(await screen.findByText("Sending 2 invitations…")).toBeInTheDocument();
    const post = fetchMock().mock.calls.find(([, init]) => init?.method === "POST")!;
    expect(JSON.parse(String(post[1]!.body))).toEqual({
      scope: "ALL_UNSENT",
      note: "See you soon!",
    });
  });

  it("resends one invitation from the guest's menu and reports a refusal", async () => {
    let fail = false;
    const sent = guest({ ...rohan, invitationSentAt: "2027-02-02T06:00:00.000Z" });
    fetchMock().mockImplementation((url, init) => {
      if (init?.method === "POST") {
        return fail
          ? json(
              {
                error: {
                  code: "RATE_LIMITED",
                  message: "Today's email limit has been reached. Please try again tomorrow.",
                },
              },
              429,
            )
          : json({ success: true });
      }
      if (String(url) === "/api/email-batches/latest") return json({ data: null });
      if (String(url).startsWith("/api/guests/rsvp-summary")) return json({ data: summary });
      if (String(url) === "/api/guests/email-summary") return json({ error: {} }, 500);
      return json(pageOf([sent]));
    });
    show([sent]);
    fireEvent.click(screen.getByRole("button", { name: "More actions for Rohan Malhotra" }));
    // Rohan has replied, so there's no reminder option.
    expect(screen.queryByRole("menuitem", { name: "Send RSVP reminder" })).toBeNull();
    fireEvent.click(screen.getByRole("menuitem", { name: "Resend invitation" }));
    const confirm = screen.getByRole("dialog", { name: "Resend invitation to Rohan Malhotra?" });
    expect(confirm).toHaveTextContent("Last emailed 2 Feb");
    fireEvent.click(within(confirm).getByRole("button", { name: "Resend" }));
    expect(await screen.findByText("Invitation emailed to Rohan Malhotra")).toBeInTheDocument();
    expect(fetchMock()).toHaveBeenCalledWith(
      `/api/guests/${rohan.id}/send-invitation`,
      expect.objectContaining({ method: "POST" }),
    );

    fail = true;
    fireEvent.click(screen.getByRole("button", { name: "More actions for Rohan Malhotra" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Resend invitation" }));
    fireEvent.click(screen.getByRole("button", { name: "Resend" }));
    expect(
      await screen.findByText("Today's email limit has been reached. Please try again tomorrow."),
    ).toBeInTheDocument();
  });

  it("shows sending progress and lets you retry failures", async () => {
    let status = {
      batchId: "e".repeat(24),
      type: "GUEST_INVITATION",
      total: 10,
      sent: 3,
      failed: 0,
      pending: 7,
      cancelled: 0,
      done: false,
      dailyLimitReached: false,
      createdAt: "2027-02-01T00:00:00.000Z",
    };
    fetchMock().mockImplementation((url) => {
      if (String(url) === "/api/email-batches/latest") return json({ data: status });
      if (String(url).includes("retry-failed")) return json({ data: { retried: 2 } });
      if (String(url).startsWith("/api/guests/rsvp-summary")) return json({ data: summary });
      return json(pageOf([rohan]));
    });
    show([rohan]);
    expect(await screen.findByText("Sending invitations… 3 of 10 sent")).toBeInTheDocument();
    cleanup();
    status = { ...status, sent: 8, failed: 2, pending: 0, done: true };
    show([rohan]);
    expect(await screen.findByText("8 sent · 2 couldn't be delivered.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry failed" }));
    expect(await screen.findByText("Retrying the failed emails…")).toBeInTheDocument();
  });
});
