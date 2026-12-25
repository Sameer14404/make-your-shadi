// @vitest-environment happy-dom
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { MemberView, PendingInvitationView } from "@/modules/member-invitations/schemas";

const replace = vi.fn();
const refresh = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, refresh, push: vi.fn() }),
}));

import { MembersPanel } from "./members-panel";

const members: MemberView[] = [
  {
    membershipId: "m1",
    user: { id: "u1", name: "Akshay Saini", email: "akshay@example.com" },
    role: "ADMIN",
    joinedAt: "2026-12-12T06:00:00.000Z",
  },
  {
    membershipId: "m2",
    user: { id: "u2", name: "Rahul Verma", email: "rahul.v@example.com" },
    role: "MANAGER",
    joinedAt: "2026-12-18T06:00:00.000Z",
  },
];
const pending: PendingInvitationView = {
  id: "i1",
  email: "meera@example.com",
  role: "MANAGER",
  status: "PENDING",
  expiresAt: "2026-12-31T12:00:00.000Z",
  isExpired: false,
};
const expired: PendingInvitationView = {
  ...pending,
  id: "i2",
  email: "vikram@example.com",
  role: "ADMIN",
  isExpired: true,
};

function renderPanel(props: Partial<Parameters<typeof MembersPanel>[0]> = {}) {
  return render(
    <MembersPanel
      role="ADMIN"
      currentUserId="u1"
      members={members}
      invitations={[pending, expired]}
      timeZone="Asia/Kolkata"
      now="2026-12-25T12:00:00.000Z"
      {...props}
    />,
  );
}

function mockFetch(...responses: Array<[number, unknown]>) {
  const fn = vi.fn();
  for (const [status, body] of responses)
    fn.mockImplementationOnce(async () => Response.json(body, { status }));
  vi.stubGlobal("fetch", fn);
  return fn;
}

const fillEmail = (value: string) =>
  fireEvent.change(screen.getByLabelText("Email address"), { target: { value } });
const send = () => fireEvent.click(screen.getByRole("button", { name: /Send invitation|Sending/ }));

beforeEach(() => {
  replace.mockReset();
  refresh.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

describe("MembersPanel", () => {
  it("shows members, the You tag and pending invitations", () => {
    renderPanel();
    const list = within(screen.getByRole("region", { name: "Members (2)" }));
    expect(list.getByText("Akshay Saini")).toBeInTheDocument();
    expect(list.getByText("You")).toBeInTheDocument();
    expect(list.getByText("Joined 12 Dec 2026")).toBeInTheDocument();
    const invites = within(screen.getByRole("region", { name: "Pending invitations (2)" }));
    expect(invites.getByText("Expires in 6 days")).toBeInTheDocument();
    expect(invites.getByText("Expired")).toBeInTheDocument();
  });

  it("explains each role in the picker", () => {
    renderPanel();
    expect(screen.getByRole("radio", { name: "Manager" })).toHaveAttribute("aria-checked", "true");
    fireEvent.click(screen.getByRole("radio", { name: "Admin" }));
    expect(screen.getByText("Admin: can also invite and manage members.")).toBeInTheDocument();
  });

  it("sends an invitation and adds it to the pending list", async () => {
    const fetchMock = mockFetch([
      201,
      { data: { ...pending, id: "i9", email: "rahul@example.com", role: "ADMIN" } },
    ]);
    renderPanel();
    fillEmail("rahul@example.com");
    fireEvent.click(screen.getByRole("radio", { name: "Admin" }));
    send();
    expect(await screen.findByText("Invitation sent to rahul@example.com")).toBeInTheDocument();
    expect(JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string)).toEqual({
      email: "rahul@example.com",
      role: "ADMIN",
    });
    expect(screen.getByRole("region", { name: "Pending invitations (3)" })).toBeInTheDocument();
    expect(screen.getByLabelText("Email address")).toHaveValue("");
  });

  it("checks the email before sending", () => {
    const fetchMock = mockFetch();
    renderPanel();
    fillEmail("not-an-email");
    send();
    expect(screen.getByText("Enter a valid email address")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows 'already a member' and 'already pending' under the field", async () => {
    mockFetch([
      409,
      {
        error: {
          code: "ALREADY_MEMBER",
          message: "x",
          details: { email: "This person is already a member" },
        },
      },
    ]);
    renderPanel();
    fillEmail("rahul.v@example.com");
    send();
    expect(await screen.findByText("This person is already a member")).toBeInTheDocument();
  });

  it("explains when the email couldn't be sent, and retries", async () => {
    const fetchMock = mockFetch(
      [503, { error: { code: "EXTERNAL_SERVICE_ERROR", message: "x" } }],
      [201, { data: { ...pending, id: "i9", email: "rahul@example.com" } }],
    );
    renderPanel();
    fillEmail("rahul@example.com");
    send();
    expect(
      await screen.findByText("Couldn't send the invitation. Please try again."),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Invitation sent to rahul@example.com")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("shows the offline banner", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );
    renderPanel();
    fillEmail("rahul@example.com");
    send();
    expect(await screen.findByRole("alert")).toHaveTextContent("You're offline");
  });

  it("asks before revoking, then removes the invitation", async () => {
    const fetchMock = mockFetch([200, { data: { id: "i1", status: "REVOKED" } }]);
    renderPanel();
    fireEvent.click(
      screen.getByRole("button", { name: "Revoke invitation for meera@example.com" }),
    );
    const dialog = screen.getByRole("dialog", { name: "Revoke invitation?" });
    expect(dialog).toHaveTextContent(
      "meera@example.com won't be able to use this invitation link.",
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Revoke" }));
    expect(await screen.findByText("Invitation revoked")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/members/invitations/i1",
      expect.objectContaining({ method: "DELETE" }),
    );
    expect(screen.queryByText("meera@example.com")).not.toBeInTheDocument();
  });

  it("can keep the invitation", () => {
    const fetchMock = mockFetch();
    renderPanel();
    fireEvent.click(
      screen.getByRole("button", { name: "Revoke invitation for meera@example.com" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Keep invitation" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("asks before removing a member, then takes them off the list", async () => {
    const fetchMock = mockFetch([200, { data: { membershipId: "m2", removed: true } }]);
    renderPanel();
    // Nobody can remove themselves.
    expect(
      screen.queryByRole("button", { name: "Remove Akshay Saini from the wedding" }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Remove Rahul Verma from the wedding" }));
    const dialog = screen.getByRole("dialog", { name: "Remove Rahul Verma?" });
    expect(dialog).toHaveTextContent("rahul.v@example.com");
    expect(dialog).toHaveTextContent("lose access to this wedding");
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove" }));
    expect(await screen.findByText("Rahul Verma was removed from the wedding")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/members/m2",
      expect.objectContaining({ method: "DELETE" }),
    );
    expect(screen.getByRole("region", { name: "Members (1)" })).toBeInTheDocument();
    expect(screen.queryByText("rahul.v@example.com")).not.toBeInTheDocument();
  });

  it("can keep the member", () => {
    const fetchMock = mockFetch();
    renderPanel();
    fireEvent.click(screen.getByRole("button", { name: "Remove Rahul Verma from the wedding" }));
    fireEvent.click(screen.getByRole("button", { name: "Keep member" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByText("rahul.v@example.com")).toBeInTheDocument();
  });

  it("explains the last-Admin rule and retries a failed removal", async () => {
    const fetchMock = mockFetch(
      [500, { error: { code: "INTERNAL_ERROR", message: "Something went wrong" } }],
      [409, { error: { code: "LAST_ADMIN", message: "A wedding needs at least one Admin." } }],
    );
    renderPanel();
    fireEvent.click(screen.getByRole("button", { name: "Remove Rahul Verma from the wedding" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Remove" }));
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("A wedding needs at least one Admin.")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(refresh).toHaveBeenCalled();
    expect(screen.getByText("rahul.v@example.com")).toBeInTheDocument();
  });

  it("doesn't offer Remove to Managers", () => {
    renderPanel({ role: "MANAGER", currentUserId: "u2", invitations: [] });
    expect(screen.queryByRole("button", { name: /^Remove / })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Change role/ })).not.toBeInTheDocument();
  });

  it("changes a member's role in a dialog", async () => {
    const fetchMock = mockFetch([200, { data: { membershipId: "m2", role: "ADMIN" } }]);
    renderPanel();
    expect(
      screen.queryByRole("button", { name: "Change role for Akshay Saini" }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Change role for Rahul Verma" }));
    const dialog = screen.getByRole("dialog", { name: "Change Rahul Verma's role" });
    const save = within(dialog).getByRole("button", { name: "Save role" });
    // Nothing to save until the role differs.
    expect(save).toBeDisabled();
    expect(within(dialog).getByRole("radio", { name: "Manager" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    fireEvent.click(within(dialog).getByRole("radio", { name: "Admin" }));
    expect(save).toBeEnabled();
    fireEvent.click(save);

    expect(await screen.findByText("Rahul Verma is now an Admin")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/members/m2",
      expect.objectContaining({ method: "PATCH", body: JSON.stringify({ role: "ADMIN" }) }),
    );
    const row = screen.getByText("rahul.v@example.com").closest("li")!;
    expect(within(row).getByText("Admin")).toBeInTheDocument();
  });

  it("can cancel a role change", () => {
    const fetchMock = mockFetch();
    renderPanel();
    fireEvent.click(screen.getByRole("button", { name: "Change role for Rahul Verma" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("radio", { name: "Admin" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("explains the last-Admin rule on a role change", async () => {
    mockFetch([
      409,
      { error: { code: "LAST_ADMIN", message: "A wedding needs at least one Admin." } },
    ]);
    renderPanel();
    fireEvent.click(screen.getByRole("button", { name: "Change role for Rahul Verma" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("radio", { name: "Admin" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save role" }));
    expect(await screen.findByText("A wedding needs at least one Admin.")).toBeInTheDocument();
    expect(refresh).toHaveBeenCalled();
  });

  it("shows an empty pending list", () => {
    renderPanel({ invitations: [] });
    expect(screen.getByText("No pending invitations")).toBeInTheDocument();
  });

  it("shows Managers a read-only list", () => {
    renderPanel({ role: "MANAGER", currentUserId: "u2", invitations: [] });
    expect(screen.queryByLabelText("Email address")).not.toBeInTheDocument();
    expect(screen.queryByText(/Pending invitations/)).not.toBeInTheDocument();
    expect(screen.getByText("Only Admins can invite or manage members.")).toBeInTheDocument();
    expect(screen.getByText("Rahul Verma")).toBeInTheDocument();
  });

  it("refreshes if the user is no longer an Admin, and signs in again on 401", async () => {
    mockFetch(
      [403, { error: { code: "FORBIDDEN", message: "x" } }],
      [401, { error: { code: "UNAUTHENTICATED", message: "x" } }],
    );
    renderPanel();
    fillEmail("rahul@example.com");
    send();
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    send();
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login?reason=expired"));
  });
});
