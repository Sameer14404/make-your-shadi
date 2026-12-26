"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type MouseEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";

import { SignOutButton } from "@/components/auth/sign-out-button";
import { Icon } from "@/components/icons";
import { cn } from "@/lib/cn";

import { LeaveGuardProvider, useLeaveCheck } from "./leave-guard";
import { NAV_GROUPS, type NavGroup, type NavItem, isActive } from "./nav-items";

export type ShellMember = { membershipId: string; name: string };

type AppShellProps = {
  children: ReactNode;
  /** Couple or wedding identity, shown on every page (PRD §12.1). */
  weddingTitle: string;
  weddingSubtitle: string;
  userName?: string;
  /** Avatars in the desktop top bar, linking to Wedding members. */
  members?: ShellMember[];
  membersHref?: string;
  groups?: readonly NavGroup[];
};

/**
 * Signed-in frame from the Stitch "Home" design: a sidebar on desktop (≥ lg);
 * on phones a top bar whose menu button opens the same navigation in a drawer.
 */
/**
 * On phones the menu is closed, so its links are never on screen and Next.js
 * never loads their pages ahead of time. Once the screen is idle, load every
 * menu page in the background so the first tap on one opens at once.
 */
function PreloadMenuPages() {
  const router = useRouter();
  useEffect(() => {
    const hrefs = [
      ...new Set(
        NAV_GROUPS.flatMap((group) =>
          group.items.flatMap((item) => (item.href ? [item.href.split("#")[0]!] : [])),
        ),
      ),
    ];
    const run = () => hrefs.forEach((href) => router.prefetch(href));
    if ("requestIdleCallback" in window) {
      const id = window.requestIdleCallback(run, { timeout: 3000 });
      return () => window.cancelIdleCallback(id);
    }
    const timer = setTimeout(run, 1500);
    return () => clearTimeout(timer);
  }, [router]);
  return null;
}

export function AppShell(props: AppShellProps) {
  return (
    <LeaveGuardProvider>
      <PreloadMenuPages />
      <Shell {...props} />
    </LeaveGuardProvider>
  );
}

function Shell({
  children,
  weddingTitle,
  weddingSubtitle,
  userName,
  members = [],
  membersHref,
  groups = NAV_GROUPS,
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
  const footer = <SidebarFooter userName={userName} />;

  return (
    <div data-theme="light" className="flex min-h-dvh bg-background text-fg">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-[260px] shrink-0 flex-col border-r border-border bg-surface lg:flex">
        <div className="border-b border-border px-5 pt-6 pb-5">{identity}</div>
        <SideNav groups={groups} />
        {footer}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-surface px-2 lg:hidden">
          <button
            ref={menuButtonRef}
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-expanded={drawerOpen}
            aria-controls={drawerId}
            className="flex size-11 items-center justify-center rounded-lg text-fg hover:bg-subtle"
          >
            <Icon name="menu" size={24} />
            <span className="sr-only">Open navigation</span>
          </button>
          <p className="min-w-0 flex-1 truncate font-heading text-lg font-semibold">
            {weddingTitle}
          </p>
          <MemberAvatars members={members} href={membersHref} />
        </header>

        {/* Desktop top bar */}
        {members.length > 0 ? (
          <header className="sticky top-0 z-20 hidden h-14 items-center justify-end border-b border-border bg-surface/90 px-8 backdrop-blur lg:flex">
            <MemberAvatars members={members} href={membersHref} />
          </header>
        ) : null}

        <main className="flex-1">{children}</main>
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
            className="absolute inset-y-0 left-0 flex w-[min(18rem,85vw)] flex-col bg-surface shadow-xl"
          >
            <div className="flex items-start justify-between gap-2 border-b border-border py-4 pr-2 pl-5">
              {identity}
              <button
                ref={closeButtonRef}
                type="button"
                onClick={closeDrawer}
                className="flex size-11 shrink-0 items-center justify-center rounded-lg text-fg hover:bg-subtle"
              >
                <Icon name="close" size={24} />
                <span className="sr-only">Close navigation</span>
              </button>
            </div>
            <SideNav groups={groups} onNavigate={() => setDrawerOpen(false)} />
            {footer}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function WeddingIdentity({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="min-w-0">
      <p className="font-heading text-xl leading-7 font-semibold break-words">{title}</p>
      <p className="mt-0.5 text-xs text-fg-secondary">{subtitle}</p>
    </div>
  );
}

function SideNav({ groups, onNavigate }: { groups: readonly NavGroup[]; onNavigate?: () => void }) {
  return (
    <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 py-4">
      <div className="flex flex-col gap-4">
        {groups.map((group, index) => (
          <div key={group.label ?? index} className="flex flex-col gap-0.5">
            {group.label ? (
              <p className="px-3 pb-1 text-xs font-medium text-fg-secondary">{group.label}</p>
            ) : null}
            <ul className="flex flex-col gap-0.5">
              {group.items.map((item) => (
                <li key={item.label}>
                  <NavEntry item={item} onNavigate={onNavigate} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </nav>
  );
}

function NavEntry({ item, onNavigate }: { item: NavItem; onNavigate?: () => void }) {
  const pathname = usePathname() ?? "";
  const leaveBlocked = useLeaveCheck();
  const base = "flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm";

  if (!item.href) {
    return (
      <span className={cn(base, "text-fg-secondary/80")} aria-disabled="true">
        <Icon name={item.icon} size={20} className="opacity-70" />
        <span className="flex-1">{item.label}</span>
        <span className="rounded-full border border-border px-2 py-0.5 text-[11px] leading-4 text-fg-secondary">
          Soon
        </span>
      </span>
    );
  }

  const href = item.href;
  const active = !item.shortcut && isActive(href, pathname);
  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    if (leaveBlocked(href)) {
      event.preventDefault();
      onNavigate?.();
      return;
    }
    onNavigate?.();
  }
  return (
    <Link
      href={href}
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cn(
        base,
        "font-medium transition-colors",
        active ? "bg-primary-tint text-fg" : "text-fg hover:bg-subtle",
      )}
    >
      <Icon name={item.icon} size={20} />
      <span>{item.label}</span>
    </Link>
  );
}

function SidebarFooter({ userName }: { userName?: string }) {
  return (
    <div className="flex items-center justify-between gap-2 border-t border-border px-5 py-3">
      {userName ? <p className="min-w-0 truncate text-sm font-medium">{userName}</p> : <span />}
      <SignOutButton variant="link" />
    </div>
  );
}

const AVATAR_TONES = ["bg-primary-tint", "bg-pending-bg", "bg-done-bg", "bg-progress-bg"];

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters =
    parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0] ?? "?").slice(0, 2);
  return letters.toUpperCase();
}

function MemberAvatars({ members, href }: { members: ShellMember[]; href?: string }) {
  const leaveBlocked = useLeaveCheck();
  if (members.length === 0 || !href) return null;
  const label = `Wedding members: ${members.map((m) => m.name).join(", ")}`;
  return (
    <Link
      href={href}
      aria-label={label}
      title={label}
      onClick={(event) => {
        if (leaveBlocked(href)) event.preventDefault();
      }}
      className="flex min-h-11 items-center rounded-full px-1"
    >
      {members.map((member, index) => (
        <span
          key={member.membershipId}
          aria-hidden="true"
          className={cn(
            "-ml-2 flex size-8 items-center justify-center rounded-full border-2 border-surface text-xs font-medium text-fg first:ml-0",
            AVATAR_TONES[index % AVATAR_TONES.length],
          )}
        >
          {initialsOf(member.name)}
        </span>
      ))}
    </Link>
  );
}
