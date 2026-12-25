// @vitest-environment happy-dom
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ImgHTMLAttributes } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const replace = vi.fn();
const refresh = vi.fn();
let search = "";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, refresh, push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(search),
}));
vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ alt }: ImgHTMLAttributes<HTMLImageElement>) => <img alt={alt} />,
}));

import { LoginForm } from "./login-form";
import { SignOutButton } from "./sign-out-button";
import { SignupForm } from "./signup-form";

function mockFetch(status: number, body: unknown) {
  const fn = vi.fn(async () => Response.json(body, { status }));
  vi.stubGlobal("fetch", fn);
  return fn;
}

function fill(label: string | RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

const submit = (name: RegExp) => fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => {
  search = "";
  replace.mockReset();
  refresh.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

describe("LoginForm", () => {
  it("matches the design: wordmark heading, fields and links", () => {
    render(<LoginForm />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Make My Marriage: Sign in",
    );
    expect(screen.getByLabelText("Email ID")).toHaveAttribute("autocomplete", "email");
    expect(screen.getByLabelText("Password")).toHaveAttribute("type", "password");
    expect(screen.getByRole("link", { name: "Create an account" })).toHaveAttribute(
      "href",
      "/signup",
    );
    // One for desktop (top right) and one for mobile (bottom); CSS shows only one.
    for (const link of screen.getAllByRole("link", { name: /Back to home/ })) {
      expect(link).toHaveAttribute("href", "/");
    }
    expect(screen.queryByText(/demo/i)).not.toBeInTheDocument();
  });

  it("validates in the browser before calling the API", async () => {
    const fetchMock = mockFetch(200, {});
    render(<LoginForm />);
    submit(/^Sign in$/);
    expect(await screen.findByText("Enter your email address")).toBeInTheDocument();
    expect(screen.getByText("Enter your password")).toBeInTheDocument();
    expect(screen.getByLabelText("Email ID")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Email ID")).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();

    fill("Email ID", "not-an-email");
    expect(screen.queryByText("Enter your email address")).not.toBeInTheDocument();
  });

  it("signs in and goes to onboarding when there is no wedding yet", async () => {
    const fetchMock = mockFetch(200, {
      data: { user: { id: "1", name: "A", email: "a@b.co" }, hasWedding: false },
    });
    render(<LoginForm />);
    fill("Email ID", "a@b.co");
    fill("Password", "secret-password");
    submit(/^Sign in$/);
    expect(await screen.findByText("Signing in…")).toBeInTheDocument();
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/onboarding"));
    expect(fetchMock).toHaveBeenCalledWith("/api/auth/login", expect.anything());
  });

  it("returns to the invitation after signing in from one", async () => {
    window.history.replaceState(null, "", "/login?next=%2Fjoin%2Fabc");
    mockFetch(200, { data: { user: { id: "1", name: "A", email: "a@b.co" }, hasWedding: false } });
    render(<LoginForm />);
    expect(screen.getByRole("link", { name: "Create an account" })).toHaveAttribute(
      "href",
      "/signup?next=%2Fjoin%2Fabc",
    );
    fill("Email ID", "a@b.co");
    fill("Password", "secret-password");
    const assign = vi.spyOn(window.location, "assign").mockImplementation(() => undefined);
    submit(/^Sign in$/);
    // A full page load, so the invitation page sees the new session.
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/join/abc"));
    expect(replace).not.toHaveBeenCalled();
    assign.mockRestore();
    window.history.replaceState(null, "", "/");
  });

  it("ignores a next value that isn't an invitation link", async () => {
    window.history.replaceState(null, "", "/login?next=https%3A%2F%2Fevil.example");
    mockFetch(200, { data: { user: { id: "1", name: "A", email: "a@b.co" }, hasWedding: true } });
    render(<LoginForm />);
    fill("Email ID", "a@b.co");
    fill("Password", "secret-password");
    submit(/^Sign in$/);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/dashboard"));
    window.history.replaceState(null, "", "/");
  });

  it("signs in and goes to the dashboard when the user has a wedding", async () => {
    mockFetch(200, { data: { user: { id: "1", name: "A", email: "a@b.co" }, hasWedding: true } });
    render(<LoginForm />);
    fill("Email ID", "a@b.co");
    fill("Password", "secret-password");
    submit(/^Sign in$/);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/dashboard"));
  });

  it("shows the generic message, keeps the email and clears the password", async () => {
    mockFetch(401, { error: { code: "UNAUTHENTICATED", message: "Invalid email or password." } });
    render(<LoginForm />);
    fill("Email ID", "a@b.co");
    fill("Password", "wrong-password");
    submit(/^Sign in$/);
    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid email or password.");
    expect(screen.getByLabelText("Email ID")).toHaveValue("a@b.co");
    expect(screen.getByLabelText("Password")).toHaveValue("");
    expect(screen.getByLabelText("Password")).toHaveFocus();
    expect(replace).not.toHaveBeenCalled();
  });

  it("shows the server-problem banner and a Try again button", async () => {
    mockFetch(500, { error: { code: "INTERNAL_ERROR", message: "x" } });
    render(<LoginForm />);
    fill("Email ID", "a@b.co");
    fill("Password", "secret-password");
    submit(/^Sign in$/);
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong on our side");
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Dismiss message" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
  });

  it("shows the offline banner when the request cannot be sent", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );
    render(<LoginForm />);
    fill("Email ID", "a@b.co");
    fill("Password", "secret-password");
    submit(/^Sign in$/);
    expect(await screen.findByRole("alert")).toHaveTextContent("You're offline");
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("shows the rate-limit message", async () => {
    mockFetch(429, {
      error: {
        code: "RATE_LIMITED",
        message: "Too many attempts. Please wait a few minutes and try again.",
      },
    });
    render(<LoginForm />);
    fill("Email ID", "a@b.co");
    fill("Password", "secret-password");
    submit(/^Sign in$/);
    expect(await screen.findByRole("alert")).toHaveTextContent("Too many attempts");
  });

  it.each([
    ["signed-out", "You've signed out."],
    ["expired", "You were signed out for your security. Sign in again to continue."],
  ])("shows the %s notice from the URL", (reason, text) => {
    search = `reason=${reason}`;
    render(<LoginForm />);
    expect(screen.getByRole("status")).toHaveTextContent(text);
    fireEvent.click(screen.getByRole("button", { name: "Dismiss message" }));
    expect(screen.queryByText(text)).not.toBeInTheDocument();
  });

  it("ignores unknown reasons in the URL", () => {
    search = "reason=<script>alert(1)</script>";
    render(<LoginForm />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("toggles password visibility", () => {
    render(<LoginForm />);
    const toggle = screen.getByRole("button", { name: "Show password" });
    fireEvent.click(toggle);
    expect(screen.getByLabelText("Password")).toHaveAttribute("type", "text");
    expect(screen.getByRole("button", { name: "Hide password" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });
});

describe("SignupForm", () => {
  it("shows the password rule and validates every field", async () => {
    const fetchMock = mockFetch(201, {});
    render(<SignupForm />);
    expect(screen.getByText("At least 8 characters")).toBeInTheDocument();
    fill("Your name", " ");
    fill("Email ID", "bad");
    fill("Password", "short");
    submit(/Create account/);
    expect(await screen.findByText("Enter your name")).toBeInTheDocument();
    expect(screen.getByText("Enter a valid email address")).toBeInTheDocument();
    expect(screen.getByText("Use at least 8 characters")).toBeInTheDocument();
    expect(screen.getByLabelText("Your name")).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows a duplicate email next to the email field", async () => {
    mockFetch(409, {
      error: {
        code: "EMAIL_ALREADY_EXISTS",
        message: "An account with this email already exists.",
        details: { email: "An account with this email already exists." },
      },
    });
    render(<SignupForm />);
    fill("Your name", "Priya");
    fill("Email ID", "priya@example.com");
    fill("Password", "long-enough");
    submit(/Create account/);
    expect(
      await screen.findByText("An account with this email already exists."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Email ID")).toHaveFocus();
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");
  });

  it("creates the account and goes to onboarding", async () => {
    mockFetch(201, { data: { user: { id: "1", name: "P", email: "p@x.co" }, hasWedding: false } });
    render(<SignupForm />);
    fill("Your name", "Priya");
    fill("Email ID", "priya@example.com");
    fill("Password", "long-enough");
    submit(/Create account/);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/onboarding"));
  });
});

describe("SignOutButton", () => {
  it.each([200, 401])(
    "returns to sign-in with the signed-out notice (status %i)",
    async (status) => {
      mockFetch(
        status,
        status === 200 ? { success: true } : { error: { code: "UNAUTHENTICATED" } },
      );
      render(<SignOutButton />);
      await act(async () => submit(/Sign out/));
      await waitFor(() => expect(replace).toHaveBeenCalledWith("/login?reason=signed-out"));
    },
  );

  it("explains when signing out fails", async () => {
    mockFetch(500, { error: { code: "INTERNAL_ERROR" } });
    render(<SignOutButton />);
    await act(async () => submit(/Sign out/));
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong");
    expect(replace).not.toHaveBeenCalled();
  });
});
