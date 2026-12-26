// @vitest-environment happy-dom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { WeddingDetails } from "@/modules/weddings/schemas";

const replace = vi.fn();
const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push, refresh: vi.fn() }),
}));

import { WeddingDetailsForm } from "./wedding-details-form";

const wedding: WeddingDetails = {
  id: "a".repeat(24),
  brideName: "Princi",
  groomName: "Akshay",
  title: "Akshay ❤️ Princi",
  description: "See you in Dehradun!",
  weddingDate: "2027-02-14",
  rsvpBy: null,
  timeZone: "Asia/Kolkata",
  location: { formattedAddress: "Dehradun, Uttarakhand", city: "Dehradun" },
  website: {
    slug: "princi-akshay-14022027",
    theme: "CLASSIC",
    isPublished: false,
    welcomeMessage: null,
  },
  gallery: { isEnabled: true, guestUploadsEnabled: true },
  livestream: { youtubeUrl: null, isEnabled: false },
};

function renderForm(overrides: Partial<WeddingDetails> = {}) {
  return render(
    <WeddingDetailsForm
      wedding={{ ...wedding, ...overrides }}
      websiteAddress="localhost:3005/w/princi-akshay-14022027"
      today="2026-12-25"
    />,
  );
}

function mockFetch(...responses: Array<[number, unknown]>) {
  const fn = vi.fn();
  for (const [status, body] of responses) {
    fn.mockImplementationOnce(async () => Response.json(body, { status }));
  }
  vi.stubGlobal("fetch", fn);
  return fn;
}

const fill = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const save = () => screen.getByRole("button", { name: /Save changes|Saving/ });
const sent = (fn: ReturnType<typeof vi.fn>, call = 0) => {
  const init = fn.mock.calls[call][1] as RequestInit;
  return { method: init.method, body: JSON.parse(init.body as string) };
};

beforeEach(() => {
  replace.mockReset();
  push.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

describe("WeddingDetailsForm", () => {
  it("shows the saved details, countdown and website address", () => {
    renderForm();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Wedding details");
    expect(screen.getByLabelText("Bride's name")).toHaveValue("Princi");
    expect(screen.getByLabelText("City")).toHaveValue("Dehradun, Uttarakhand");
    expect(screen.getByText("51 days to go")).toBeInTheDocument();
    expect(screen.getByText("20 / 500")).toBeInTheDocument();
    expect(screen.getByText(/localhost:3005\/w\/princi-akshay-14022027/)).toBeInTheDocument();
    expect(save()).toBeDisabled();
    expect(screen.queryByText("You have unsaved changes")).not.toBeInTheDocument();
  });

  it("shows the default title when none is stored", () => {
    renderForm({ title: null });
    expect(screen.getByLabelText("Wedding title")).toHaveValue("Akshay ❤️ Princi");
  });

  it("enables saving once something changes, and back again when undone", () => {
    renderForm();
    fill("City", "Mussoorie, Uttarakhand");
    expect(screen.getByText("You have unsaved changes")).toBeInTheDocument();
    expect(save()).toBeEnabled();
    fill("City", "Dehradun, Uttarakhand");
    expect(save()).toBeDisabled();
  });

  it("sends only the changed fields and shows the saved banner", async () => {
    const fetchMock = mockFetch([
      200,
      {
        data: {
          ...wedding,
          location: { formattedAddress: "Mussoorie, Uttarakhand", city: "Mussoorie" },
          description: null,
        },
      },
    ]);
    renderForm();
    fill("City", "Mussoorie, Uttarakhand");
    fill("A short note", "");
    fireEvent.click(save());
    expect(await screen.findByText("Wedding details saved.")).toBeInTheDocument();
    expect(sent(fetchMock)).toEqual({
      method: "PATCH",
      body: { location: { formattedAddress: "Mussoorie, Uttarakhand" }, description: "" },
    });
    expect(save()).toBeDisabled();
    expect(screen.queryByText("You have unsaved changes")).not.toBeInTheDocument();
  });

  it("shows the design's validation messages without calling the API", () => {
    const fetchMock = mockFetch();
    renderForm();
    fill("Bride's name", " ");
    fill("Wedding date", "2025-02-14");
    fill("City", "");
    fireEvent.click(save());
    expect(screen.getByText("Enter the bride's name")).toBeInTheDocument();
    expect(screen.getByText("Choose a date from today onwards")).toBeInTheDocument();
    expect(screen.getByText("Enter your city")).toBeInTheDocument();
    expect(screen.getByLabelText("Bride's name")).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("still saves other details after the wedding date has passed", async () => {
    const fetchMock = mockFetch([
      200,
      { data: { ...wedding, weddingDate: "2026-01-10", title: "Married!" } },
    ]);
    renderForm({ weddingDate: "2026-01-10" });
    fill("Wedding title", "Married!");
    fireEvent.click(save());
    await screen.findByText("Wedding details saved.");
    expect(sent(fetchMock).body).toEqual({ title: "Married!" });
  });

  it("shows server field errors next to the field", async () => {
    mockFetch([
      400,
      {
        error: {
          code: "VALIDATION_ERROR",
          details: { "location.formattedAddress": "Enter your city" },
        },
      },
    ]);
    renderForm();
    fill("City", "Somewhere");
    fireEvent.click(save());
    expect(await screen.findByText("Enter your city")).toBeInTheDocument();
  });

  it("offers Try again after a server error", async () => {
    const fetchMock = mockFetch(
      [500, { error: { code: "INTERNAL_ERROR" } }],
      [200, { data: { ...wedding, groomName: "Akshay K" } }],
    );
    renderForm();
    fill("Groom's name", "Akshay K");
    fireEvent.click(save());
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong on our side");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Wedding details saved.")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("shows the offline banner", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );
    renderForm();
    fill("Groom's name", "Akshay K");
    fireEvent.click(save());
    expect(await screen.findByRole("alert")).toHaveTextContent("You're offline");
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("sends the user to sign in when the session ended", async () => {
    mockFetch([401, { error: { code: "UNAUTHENTICATED", message: "Please sign in" } }]);
    renderForm();
    fill("Groom's name", "Akshay K");
    fireEvent.click(save());
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login?reason=expired"));
  });

  it("sends the user to onboarding when the wedding is gone", async () => {
    mockFetch([404, { error: { code: "NOT_FOUND", message: "You don't have a wedding yet" } }]);
    renderForm();
    fill("Groom's name", "Akshay K");
    fireEvent.click(save());
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/onboarding"));
  });

  it("Cancel without changes goes straight to the dashboard", () => {
    renderForm();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(push).toHaveBeenCalledWith("/dashboard");
  });

  it("asks before discarding unsaved changes", () => {
    renderForm();
    fill("City", "Mussoorie");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    const dialog = screen.getByRole("dialog", { name: "Discard unsaved changes?" });
    expect(screen.getByRole("button", { name: "Keep editing" })).toHaveFocus();

    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
    expect(screen.getByLabelText("City")).toHaveValue("Mussoorie");

    fireEvent.click(screen.getByRole("link", { name: /Back to dashboard/ }));
    fireEvent.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(push).toHaveBeenCalledWith("/dashboard");
  });
});
