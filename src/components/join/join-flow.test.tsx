// @vitest-environment happy-dom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ImgHTMLAttributes } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PublicInvitationView } from "@/modules/member-invitations/schemas";

const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, refresh: vi.fn(), push: vi.fn() }),
}));
vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ alt }: ImgHTMLAttributes<HTMLImageElement>) => <img alt={alt} />,
}));

import { JoinFlow, type JoinScreen } from "./join-flow";

const view: PublicInvitationView = {
  email: "rahul@example.com",
  role: "MANAGER",
  invitedByName: "Akshay Saini",
  wedding: {
    title: "Akshay ❤️ Princi",
    brideName: "Princi",
    groomName: "Akshay",
    weddingDate: "2027-02-14",
    place: "Dehradun, Uttarakhand",
  },
};
const PATH = "/join/abc";

const renderFlow = (initial: JoinScreen) => render(<JoinFlow initial={initial} joinPath={PATH} />);

function mockFetch(status: number, body: unknown) {
  const fn = vi.fn(async () => Response.json(body, { status }));
  vi.stubGlobal("fetch", fn);
  return fn;
}

beforeEach(() => replace.mockReset());
afterEach(() => vi.unstubAllGlobals());

describe("JoinFlow", () => {
  it("signed out: shows the invitation and links back here after sign-up or sign-in", () => {
    renderFlow({ screen: "signed-out", view });
    expect(
      screen.getByRole("heading", { name: "Join Akshay ❤️ Princi's wedding" }),
    ).toBeInTheDocument();
    expect(screen.getByText("14 February 2027 · Dehradun, Uttarakhand")).toBeInTheDocument();
    expect(screen.getByText("as Manager")).toBeInTheDocument();
    expect(screen.getByText("Invited by Akshay Saini")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Create an account" })).toHaveAttribute(
      "href",
      "/signup?next=%2Fjoin%2Fabc",
    );
    expect(screen.getByRole("link", { name: "I already have an account" })).toHaveAttribute(
      "href",
      "/login?next=%2Fjoin%2Fabc",
    );
  });

  it("joins and shows the success screen", async () => {
    const fetchMock = mockFetch(200, { data: { weddingId: "w", role: "MANAGER" } });
    renderFlow({ screen: "join", view, signedInEmail: "rahul@example.com" });
    fireEvent.click(screen.getByRole("button", { name: "Join wedding" }));
    expect(
      await screen.findByRole("heading", { name: "You've joined the wedding" }),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/member-invitations/abc/accept",
      expect.objectContaining({ method: "POST" }),
    );
    expect(screen.getByRole("link", { name: /Go to your dashboard/ })).toHaveAttribute(
      "href",
      "/dashboard",
    );
  });

  it.each([
    [409, "INVITATION_ALREADY_ACCEPTED", "This invitation has already been used"],
    [409, "ALREADY_HAS_WEDDING", "You already belong to a wedding"],
    [400, "TOKEN_EXPIRED", "This invitation has expired"],
    [400, "INVALID_TOKEN", "This invitation link isn't valid"],
    [403, "INVITATION_EMAIL_MISMATCH", "Join Akshay ❤️ Princi's wedding"],
  ])("maps a %s %s on join to its screen", async (status, code, heading) => {
    mockFetch(status, { error: { code, message: "x" } });
    renderFlow({ screen: "join", view, signedInEmail: "rahul@example.com" });
    fireEvent.click(screen.getByRole("button", { name: "Join wedding" }));
    expect(await screen.findByRole("heading", { name: heading })).toBeInTheDocument();
  });

  it("offers Try again after a server problem", async () => {
    mockFetch(500, { error: { code: "INTERNAL_ERROR" } });
    renderFlow({ screen: "join", view, signedInEmail: "rahul@example.com" });
    fireEvent.click(screen.getByRole("button", { name: "Join wedding" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong");
    expect(screen.getAllByRole("button", { name: /Try again/ }).length).toBeGreaterThan(0);
  });

  it("goes to sign-in and back if the session ended", async () => {
    mockFetch(401, { error: { code: "UNAUTHENTICATED", message: "x" } });
    renderFlow({ screen: "join", view, signedInEmail: "rahul@example.com" });
    fireEvent.click(screen.getByRole("button", { name: "Join wedding" }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login?next=%2Fjoin%2Fabc"));
  });

  it("mismatch: explains and signs out to switch account", async () => {
    // The real logout response shape: no `data` field.
    const fetchMock = mockFetch(200, { success: true });
    renderFlow({ screen: "mismatch", view, signedInEmail: "priya@example.com" });
    expect(screen.getByRole("status")).toHaveTextContent(
      "This invitation is for rahul@example.com, but you're signed in as priya@example.com.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Sign out and switch account" }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login?next=%2Fjoin%2Fabc"));
    expect(fetchMock).toHaveBeenCalledWith("/api/auth/logout", expect.anything());
  });

  it.each([
    [{ screen: "invalid" } as JoinScreen, "This invitation link isn't valid", "Go to home"],
    [{ screen: "expired" } as JoinScreen, "This invitation has expired", "Go to home"],
    [
      { screen: "used", signedIn: false } as JoinScreen,
      "This invitation has already been used",
      "Sign in",
    ],
    [
      { screen: "has-wedding", sameWedding: true } as JoinScreen,
      "You're already a member",
      "Go to your dashboard",
    ],
  ])("shows %o with one clear action", (initial, heading, action) => {
    renderFlow(initial);
    expect(screen.getByRole("heading", { name: heading })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: action })).toBeInTheDocument();
  });
});
