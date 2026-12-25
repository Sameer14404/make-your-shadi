// @vitest-environment happy-dom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ImgHTMLAttributes } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, refresh: vi.fn(), push: vi.fn() }),
}));
vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ alt }: ImgHTMLAttributes<HTMLImageElement>) => <img alt={alt} />,
}));

import { OnboardingFlow } from "./onboarding-flow";

const created = {
  id: "a".repeat(24),
  brideName: "Princi",
  groomName: "Akshay",
  weddingDate: "2099-02-14",
  website: { slug: "princi-akshay-14022099" },
};

function mockFetch(...responses: Array<[number, unknown]>) {
  const fn = vi.fn();
  for (const [status, body] of responses) {
    fn.mockImplementationOnce(async () => Response.json(body, { status }));
  }
  vi.stubGlobal("fetch", fn);
  return fn;
}

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const fill = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const sentBody = (fn: ReturnType<typeof vi.fn>, call = 0) =>
  JSON.parse((fn.mock.calls[call][1] as RequestInit).body as string);

function toStep3() {
  click(/Get started/);
  fill("Bride's name", "Princi");
  fill("Groom's name", "Akshay");
  click("Continue");
  fill("Wedding date", "2099-02-14");
  fill("City", "Dehradun, Uttarakhand");
  click("Continue");
}

beforeEach(() => replace.mockReset());
afterEach(() => vi.unstubAllGlobals());

describe("OnboardingFlow", () => {
  it("starts with the welcome screen", () => {
    render(<OnboardingFlow />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Let's set up your wedding",
    );
    expect(screen.getByText(/Invited by family\?/)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Sign out" }).length).toBeGreaterThan(0);
  });

  it("mentions a pending invitation without offering a link", () => {
    render(<OnboardingFlow hasPendingInvitation />);
    expect(screen.getByRole("status")).toHaveTextContent(
      "You have a pending wedding invitation. To join that wedding, open the invitation link we emailed you.",
    );
  });

  it("step 1 requires both names", () => {
    render(<OnboardingFlow />);
    click(/Get started/);
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "1");
    click("Continue");
    expect(screen.getByText("Enter the bride's name")).toBeInTheDocument();
    expect(screen.getByText("Enter the groom's name")).toBeInTheDocument();
    expect(screen.getByLabelText("Bride's name")).toHaveFocus();
  });

  it("step 2 requires a date from today onwards and a city", () => {
    render(<OnboardingFlow />);
    click(/Get started/);
    fill("Bride's name", "Princi");
    fill("Groom's name", "Akshay");
    click("Continue");
    click("Continue");
    expect(screen.getByText("Choose your wedding date")).toBeInTheDocument();
    expect(screen.getByText("Enter your city")).toBeInTheDocument();

    fill("Wedding date", "2020-01-01");
    fill("City", "Dehradun");
    click("Continue");
    expect(screen.getByText("Choose a date from today onwards")).toBeInTheDocument();
  });

  it("keeps answers when going back", () => {
    render(<OnboardingFlow />);
    click(/Get started/);
    fill("Bride's name", "Princi");
    fill("Groom's name", "Akshay");
    click("Continue");
    click("Back");
    expect(screen.getByLabelText("Bride's name")).toHaveValue("Princi");
  });

  it("pre-fills the title as Groom ❤️ Bride and creates the wedding", async () => {
    const fetchMock = mockFetch([201, { data: created }]);
    render(<OnboardingFlow />);
    toStep3();
    expect(screen.getByText("Optional")).toBeInTheDocument();
    expect(screen.getByLabelText("Wedding title")).toHaveValue("Akshay ❤️ Princi");
    fill("A short note (optional)", "See you there!");
    click("Create wedding");

    expect(await screen.findByRole("heading", { name: "You're all set" })).toBeInTheDocument();
    expect(sentBody(fetchMock)).toEqual({
      brideName: "Princi",
      groomName: "Akshay",
      weddingDate: "2099-02-14",
      location: { formattedAddress: "Dehradun, Uttarakhand" },
      title: "Akshay ❤️ Princi",
      description: "See you there!",
    });
    expect(screen.getByRole("heading", { name: "Akshay ❤️ Princi" })).toBeInTheDocument();
    expect(screen.getByText("14 February 2099 · Dehradun, Uttarakhand")).toBeInTheDocument();
    expect(screen.getByText(/days to go/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Go to your dashboard/ })).toHaveAttribute(
      "href",
      "/dashboard",
    );
  });

  it("'Skip for now' creates the wedding without the optional fields", async () => {
    const fetchMock = mockFetch([201, { data: created }]);
    render(<OnboardingFlow />);
    toStep3();
    fill("Wedding title", "Something else");
    click("Skip for now");
    expect(await screen.findByRole("heading", { name: "You're all set" })).toBeInTheDocument();
    expect(sentBody(fetchMock)).not.toHaveProperty("title");
    expect(sentBody(fetchMock)).not.toHaveProperty("description");
    expect(screen.getByRole("heading", { name: "Akshay ❤️ Princi" })).toBeInTheDocument();
  });

  it("shows the server-problem banner and retries the same action", async () => {
    const fetchMock = mockFetch(
      [500, { error: { code: "INTERNAL_ERROR" } }],
      [201, { data: created }],
    );
    render(<OnboardingFlow />);
    toStep3();
    click("Skip for now");
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong on our side");
    click(/Try again/);
    expect(await screen.findByRole("heading", { name: "You're all set" })).toBeInTheDocument();
    expect(sentBody(fetchMock, 1)).not.toHaveProperty("title");
  });

  it("shows the offline banner", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );
    render(<OnboardingFlow />);
    toStep3();
    click("Create wedding");
    expect(await screen.findByRole("alert")).toHaveTextContent("You're offline");
  });

  it("returns to the right step for a server field error", async () => {
    mockFetch([
      400,
      {
        error: {
          code: "VALIDATION_ERROR",
          details: { weddingDate: "Choose a date from today onwards" },
        },
      },
    ]);
    render(<OnboardingFlow />);
    toStep3();
    click("Create wedding");
    expect(await screen.findByText("Choose a date from today onwards")).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "2");
  });

  it("explains when the user already has a wedding", async () => {
    mockFetch([
      409,
      { error: { code: "ALREADY_HAS_WEDDING", message: "You already have a wedding." } },
    ]);
    render(<OnboardingFlow />);
    toStep3();
    click("Create wedding");
    expect(await screen.findByRole("status")).toHaveTextContent("You already have a wedding.");
    expect(screen.getByRole("link", { name: /Go to your dashboard/ })).toHaveAttribute(
      "href",
      "/dashboard",
    );
  });

  it("sends the user to sign in when the session has ended", async () => {
    mockFetch([401, { error: { code: "UNAUTHENTICATED", message: "Please sign in to continue" } }]);
    render(<OnboardingFlow />);
    toStep3();
    click("Create wedding");
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login?reason=expired"));
  });
});
