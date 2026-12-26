"use client";

import { createContext, useContext, useEffect, useRef, type ReactNode } from "react";

/**
 * Lets a page with unsaved changes stop navigation from the shell's menu
 * (the Wedding details form asks "Discard unsaved changes?"). A guard returns
 * true when it took over the navigation.
 */
type Guard = (href: string) => boolean;

const LeaveGuardContext = createContext<{ current: Guard | null } | null>(null);

export function LeaveGuardProvider({ children }: { children: ReactNode }) {
  const ref = useRef<Guard | null>(null);
  return <LeaveGuardContext.Provider value={ref}>{children}</LeaveGuardContext.Provider>;
}

/** Called by shell links: true means "don't navigate, the page handles it". */
export function useLeaveCheck(): (href: string) => boolean {
  const ref = useContext(LeaveGuardContext);
  return (href) => ref?.current?.(href) ?? false;
}

/** Registers `guard` while the page is mounted; pass null when there's nothing to lose. */
export function useLeaveGuard(guard: Guard | null): void {
  const ref = useContext(LeaveGuardContext);
  const latest = useRef(guard);
  useEffect(() => {
    latest.current = guard;
  });
  const active = guard !== null;
  useEffect(() => {
    if (!ref || !active) return;
    const wrapper: Guard = (href) => latest.current?.(href) ?? false;
    ref.current = wrapper;
    return () => {
      if (ref.current === wrapper) ref.current = null;
    };
  }, [ref, active]);
}
