// @vitest-environment happy-dom
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { AppShell } from "./app-shell";
import { NAV_ITEMS } from "./nav-items";

describe("AppShell", () => {
  it("renders every PRD §10 navigation item as coming soon", () => {
    render(<AppShell>content</AppShell>);
    const nav = screen.getByRole("navigation", { name: "Main" });
    for (const item of NAV_ITEMS) {
      expect(within(nav).getByText(item.label)).toBeInTheDocument();
      for (const child of item.children ?? []) {
        expect(within(nav).getByText(child.label)).toBeInTheDocument();
      }
    }
    expect(within(nav).queryAllByRole("link")).toHaveLength(0);
    expect(within(nav).getAllByText("Coming soon").length).toBeGreaterThanOrEqual(NAV_ITEMS.length);
    expect(screen.getByRole("main")).toHaveTextContent("content");
  });

  it("opens the mobile drawer and closes it with Escape, restoring focus", () => {
    render(<AppShell weddingTitle="Akshay ❤️ Princi">x</AppShell>);
    const menuButton = screen.getByRole("button", { name: "Open navigation" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    fireEvent.click(menuButton);
    const dialog = screen.getByRole("dialog", { name: "Navigation" });
    expect(menuButton).toHaveAttribute("aria-expanded", "true");
    expect(within(dialog).getByText("Akshay ❤️ Princi")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Close navigation" })).toHaveFocus();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(menuButton).toHaveFocus();
  });

  it("closes the drawer with the close button", () => {
    render(<AppShell>x</AppShell>);
    fireEvent.click(screen.getByRole("button", { name: "Open navigation" }));
    fireEvent.click(screen.getByRole("button", { name: "Close navigation" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
