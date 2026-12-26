// @vitest-environment happy-dom
import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const nav = { pathname: "/dashboard" };
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn(), prefetch: vi.fn() }),
}));

import { AppShell } from "./app-shell";
import { useLeaveGuard } from "./leave-guard";
import { NAV_GROUPS } from "./nav-items";

const members = [
  { membershipId: "m1", name: "Akshay Saini" },
  { membershipId: "m2", name: "Rahul" },
];

function renderShell(children: React.ReactNode = "content") {
  return render(
    <AppShell
      weddingTitle="Akshay ❤️ Princi"
      weddingSubtitle="14 Feb 2027 · Dehradun"
      userName="Akshay Saini"
      members={members}
      membersHref="/settings/members"
    >
      {children}
    </AppShell>,
  );
}

beforeEach(() => {
  nav.pathname = "/dashboard";
});

describe("AppShell", () => {
  it("lists every section; only built pages are links, the rest say Soon", () => {
    renderShell();
    const menu = screen.getAllByRole("navigation", { name: "Main" })[0];
    const all = NAV_GROUPS.flatMap((group) => group.items);
    for (const item of all) expect(within(menu).getByText(item.label)).toBeInTheDocument();

    const links = within(menu).getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/dashboard",
      "/events",
      "/tasks",
      "/guests",
      "/expenses",
      "/vendors",
      "/guests",
      "/website",
      "/photos",
      "/website#live-stream",
      "/settings/wedding",
      "/settings/members",
    ]);
    expect(within(menu).queryAllByText("Soon")).toHaveLength(all.filter((i) => !i.href).length);
    expect(screen.getByRole("main")).toHaveTextContent("content");
  });

  it("marks the current page", () => {
    nav.pathname = "/settings/members";
    renderShell();
    const menu = screen.getAllByRole("navigation", { name: "Main" })[0];
    expect(within(menu).getByRole("link", { name: /Wedding members/ })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(menu).getByRole("link", { name: /Dashboard/ })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("shows the wedding, the signed-in person and member initials", () => {
    renderShell();
    expect(screen.getAllByText("Akshay ❤️ Princi").length).toBeGreaterThan(0);
    expect(screen.getByText("14 Feb 2027 · Dehradun")).toBeInTheDocument();
    expect(screen.getByText("Akshay Saini")).toBeInTheDocument();
    const avatars = screen.getAllByRole("link", { name: "Wedding members: Akshay Saini, Rahul" });
    expect(avatars[0]).toHaveAttribute("href", "/settings/members");
    expect(avatars[0]).toHaveTextContent("ASRA");
  });

  it("opens the mobile drawer and closes it with Escape, restoring focus", () => {
    renderShell();
    const menuButton = screen.getByRole("button", { name: "Open navigation" });
    fireEvent.click(menuButton);
    const drawer = screen.getByRole("dialog", { name: "Navigation" });
    expect(menuButton).toHaveAttribute("aria-expanded", "true");
    expect(within(drawer).getByRole("button", { name: "Close navigation" })).toHaveFocus();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(menuButton).toHaveFocus();
  });

  it("lets a page with unsaved changes stop menu navigation", () => {
    const asked: string[] = [];
    function Guarded() {
      const [dirty, setDirty] = useState(true);
      useLeaveGuard(
        dirty
          ? (href) => {
              asked.push(href);
              return true;
            }
          : null,
      );
      return (
        <button type="button" onClick={() => setDirty(false)}>
          Save
        </button>
      );
    }
    nav.pathname = "/settings/wedding";
    renderShell(<Guarded />);
    const menu = screen.getAllByRole("navigation", { name: "Main" })[0];
    const dashboard = within(menu).getByRole("link", { name: /Dashboard/ });

    const blocked = fireEvent.click(dashboard);
    expect(blocked).toBe(false); // default prevented
    expect(asked).toEqual(["/dashboard"]);

    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(fireEvent.click(dashboard)).toBe(true);
    expect(asked).toHaveLength(1);
  });
});
