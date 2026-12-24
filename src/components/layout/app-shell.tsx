"use client";

import Link from "next/link";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/cn";

import { NAV_ITEMS, type NavItem } from "./nav-items";

type AppShellProps = {
  children: ReactNode;
  /** Couple or wedding identity, shown on every page (PRD §12.1). */
  weddingTitle?: string;
  weddingSubtitle?: string;
  items?: readonly NavItem[];
};

/**
 * Authenticated dashboard frame: a sidebar on desktop (≥ lg) and, on mobile,
 * a top bar with a menu button that opens a navigation drawer.
 */
export function AppShell({
  children,
  weddingTitle = "Your wedding",
  weddingSubtitle = "Wedding details coming soon",
  items = NAV_ITEMS,
}: AppShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const drawerId = useId();

  const closeDrawer = () => {
    setDrawerOpen(false);
    menuButtonRef.current?.focus();
  };

  useEffect(() => {
    if (!drawerOpen) return;
    closeButtonRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setDrawerOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = overflow;
    };
  }, [drawerOpen]);

  const identity = <WeddingIdentity title={weddingTitle} subtitle={weddingSubtitle} />;

  return (
    <div className="flex min-h-full flex-1 bg-background">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-72 shrink-0 flex-col overflow-y-auto border-r border-border bg-surface lg:flex">
        <div className="border-b border-border p-5">{identity}</div>
        <SideNav items={items} label="Main" />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-border bg-surface px-4 py-2 lg:hidden">
          <button
            ref={menuButtonRef}
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-expanded={drawerOpen}
            aria-controls={drawerId}
            className="-ml-2 flex size-tap items-center justify-center rounded-xl text-fg hover:bg-subtle"
          >
            <MenuIcon />
            <span className="sr-only">Open navigation</span>
          </button>
          <div className="min-w-0">{identity}</div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-10">{children}</main>
      </div>

      {/* Mobile drawer */}
      {drawerOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-fg/40" aria-hidden="true" onClick={closeDrawer} />
          <div
            id={drawerId}
            role="dialog"
            aria-modal="true"
            aria-label="Navigation"
            className="absolute inset-y-0 left-0 flex w-[min(20rem,85vw)] flex-col overflow-y-auto bg-surface shadow-xl"
          >
            <div className="flex items-start justify-between gap-2 border-b border-border p-4">
              {identity}
              <button
                ref={closeButtonRef}
                type="button"
                onClick={closeDrawer}
                className="flex size-tap shrink-0 items-center justify-center rounded-xl text-fg hover:bg-subtle"
              >
                <CloseIcon />
                <span className="sr-only">Close navigation</span>
              </button>
            </div>
            <SideNav items={items} label="Main" />
          </div>
        </div>
      ) : null}
    </div>
  );
}

function WeddingIdentity({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="min-w-0">
      <p className="truncate font-heading text-lg font-semibold text-fg">{title}</p>
      <p className="truncate text-sm text-fg-secondary">{subtitle}</p>
    </div>
  );
}

function SideNav({ items, label }: { items: readonly NavItem[]; label: string }) {
  return (
    <nav aria-label={label} className="flex-1 p-3">
      <ul className="flex flex-col gap-1">
        {items.map((item) => (
          <li key={item.label}>
            <NavEntry item={item} />
            {item.children?.length ? (
              <ul className="mt-1 mb-2 ml-4 flex flex-col gap-1 border-l border-border pl-2">
                {item.children.map((child) => (
                  <li key={child.label}>
                    <NavEntry item={child} nested />
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ul>
    </nav>
  );
}

function NavEntry({ item, nested = false }: { item: NavItem; nested?: boolean }) {
  const classes = cn(
    "flex min-h-tap items-center justify-between gap-2 rounded-xl px-3",
    nested ? "text-sm" : "font-medium",
  );

  if (item.href && !item.comingSoon) {
    return (
      <Link href={item.href} className={cn(classes, "text-fg hover:bg-subtle")}>
        {item.label}
      </Link>
    );
  }

  return (
    <span className={cn(classes, "text-fg-secondary")} aria-disabled="true">
      <span>{item.label}</span>
      <Badge tone="neutral">Coming soon</Badge>
    </span>
  );
}

function MenuIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-6"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-6"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}
