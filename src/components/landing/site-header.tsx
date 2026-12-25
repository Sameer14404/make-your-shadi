"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";

import { cn } from "@/lib/cn";

import { LOG_IN_HREF, NAV_LINKS, SIGN_UP_HREF } from "./content";
import { Icon } from "@/components/icons";
import { primaryLink, sectionShell } from "./styles";

const navLink =
  "inline-flex min-h-tap items-center text-sm font-medium text-fg-secondary transition-colors hover:text-fg";

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <header className="sticky top-0 z-20 border-b border-border bg-surface/80 backdrop-blur-md">
      <div className={cn(sectionShell, "flex h-16 items-center justify-between gap-4 lg:h-20")}>
        <Link
          href="/"
          className="inline-flex min-h-tap items-center gap-2 font-heading text-xl font-semibold text-fg sm:text-2xl"
        >
          <Icon name="flower" size={24} className="text-primary" />
          <span>Make My Marriage</span>
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-8 lg:flex">
          {NAV_LINKS.map((link) => (
            <a key={link.href} href={link.href} className={navLink}>
              {link.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-4 lg:flex">
          <Link
            href={LOG_IN_HREF}
            className="inline-flex min-h-tap items-center px-4 text-sm font-medium text-fg hover:text-primary"
          >
            Sign in
          </Link>
          <Link href={SIGN_UP_HREF} className={cn(primaryLink, "text-sm")}>
            Plan your wedding
          </Link>
        </div>

        <button
          ref={buttonRef}
          type="button"
          className="inline-flex size-12 items-center justify-center rounded-lg text-fg hover:bg-subtle lg:hidden"
          aria-expanded={open}
          aria-controls={menuId}
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((value) => !value)}
        >
          <Icon name={open ? "close" : "menu"} size={24} />
        </button>
      </div>

      <div id={menuId} hidden={!open} className="border-t border-border bg-surface lg:hidden">
        <nav aria-label="Mobile" className={cn(sectionShell, "flex flex-col py-3")}>
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className={cn(navLink, "text-base")}
              onClick={() => setOpen(false)}
            >
              {link.label}
            </a>
          ))}
          <div className="mt-3 flex flex-col gap-3 border-t border-border pt-4">
            <Link href={SIGN_UP_HREF} className={primaryLink}>
              Plan your wedding
            </Link>
            <Link
              href={LOG_IN_HREF}
              className="inline-flex min-h-tap items-center justify-center rounded-lg font-medium text-fg hover:bg-subtle"
            >
              Sign in
            </Link>
          </div>
        </nav>
      </div>
    </header>
  );
}
