// @vitest-environment happy-dom
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { FAQS, LOG_IN_HREF, SIGN_UP_HREF } from "./content";
import { LandingPage } from "./landing-page";

describe("LandingPage", () => {
  it("has exactly one h1, with the hero headline", () => {
    render(<LandingPage />);
    const headings = screen.getAllByRole("heading", { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent("Your whole wedding, beautifully organised");
  });

  it("sends sign-up and log-in calls to action to the account pages", () => {
    render(<LandingPage />);
    const signUps = screen.getAllByRole("link", { name: /plan your wedding/i });
    expect(signUps.length).toBeGreaterThanOrEqual(2);
    for (const link of signUps) expect(link).toHaveAttribute("href", SIGN_UP_HREF);
    for (const link of screen.getAllByRole("link", { name: "Sign in" })) {
      expect(link).toHaveAttribute("href", LOG_IN_HREF);
    }
  });

  it("links the in-page navigation to sections that exist", () => {
    const { container } = render(<LandingPage />);
    const main = screen.getByRole("navigation", { name: "Main" });
    for (const link of within(main).getAllByRole("link")) {
      const id = link.getAttribute("href")!.slice(1);
      expect(container.querySelector(`#${id}`)).not.toBeNull();
    }
  });

  it("formats sample money from paise in Indian numbering", () => {
    render(<LandingPage />);
    expect(screen.getByRole("img", { name: /wedding dashboard/i })).toHaveTextContent("₹12,50,000");
  });

  it("makes no promises the PRD doesn't: no Google sign-in, demo or real-time updates", () => {
    const { container } = render(<LandingPage />);
    const text = container.textContent ?? "";
    expect(text).not.toMatch(/google account|sign in with google/i);
    expect(text).not.toMatch(/demo/i);
    expect(text).not.toMatch(/real[- ]time/i);
  });

  it("renders every FAQ as a disclosure, with only the first open", () => {
    const { container } = render(<LandingPage />);
    const items = container.querySelectorAll("details");
    expect(items).toHaveLength(FAQS.length);
    expect([...items].map((item) => item.open)).toEqual(FAQS.map((_, index) => index === 0));
  });

  it("shows the UI kit link only when asked", () => {
    const { unmount } = render(<LandingPage />);
    expect(screen.queryByRole("link", { name: /ui kit/i })).toBeNull();
    unmount();
    render(<LandingPage showDevLinks />);
    expect(screen.getByRole("link", { name: /ui kit/i })).toHaveAttribute("href", "/dev/ui");
  });
});

describe("SiteHeader mobile menu", () => {
  it("opens, closes on Escape and returns focus to the menu button", () => {
    render(<LandingPage />);
    const button = screen.getByRole("button", { name: "Open menu" });
    const menu = document.getElementById(button.getAttribute("aria-controls")!)!;
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(menu).not.toBeVisible();

    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(button).toHaveAccessibleName("Close menu");
    expect(menu).toBeVisible();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(button).toHaveFocus();
  });

  it("closes when a section link is chosen", () => {
    render(<LandingPage />);
    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    const mobileNav = screen.getByRole("navigation", { name: "Mobile" });
    fireEvent.click(within(mobileNav).getByRole("link", { name: "FAQ" }));
    expect(screen.getByRole("button", { name: "Open menu" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });
});
