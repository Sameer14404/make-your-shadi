"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Icon } from "@/components/icons";
import { Spinner } from "@/components/ui/spinner";

import { loginHref } from "./auth-routes";

/**
 * POST /api/auth/logout, then back to /login with "You've signed out."
 * A 401 means the session was already gone, which is still signed out.
 */
export function SignOutButton({ variant = "button" }: { variant?: "button" | "link" } = {}) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "pending" | "offline" | "error">("idle");

  async function signOut() {
    if (state === "pending") return;
    setState("pending");
    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "same-origin",
        headers: { Accept: "application/json" },
      });
      if (response.ok || response.status === 401) {
        router.replace(loginHref("signed-out"));
        router.refresh();
        return;
      }
      setState("error");
    } catch {
      setState("offline");
    }
  }

  const failed =
    state === "offline" || state === "error" ? (
      <p role="alert" className="text-sm text-error-fg">
        {state === "offline"
          ? "You're offline. Check your connection and try again."
          : "Something went wrong on our side. Please try again in a moment."}
      </p>
    ) : null;

  if (variant === "link") {
    // Quiet text link for the onboarding header (DECISIONS #25).
    return (
      <div className="flex flex-col items-end gap-1">
        <button
          type="button"
          onClick={signOut}
          aria-disabled={state === "pending" || undefined}
          className="inline-flex min-h-tap items-center gap-1 rounded-lg bg-background/80 px-3 text-sm font-medium text-fg-secondary transition-colors hover:text-fg aria-disabled:cursor-wait"
        >
          {state === "pending" ? "Signing out…" : "Sign out"}
        </button>
        {failed}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <button
        type="button"
        onClick={signOut}
        aria-disabled={state === "pending" || undefined}
        className="inline-flex min-h-tap items-center gap-2 rounded-lg border border-primary bg-surface px-5 text-sm font-medium text-primary transition-colors hover:bg-primary-tint aria-disabled:cursor-wait"
      >
        {state === "pending" ? (
          <Spinner size="sm" label={null} />
        ) : (
          <Icon name="logout" size={20} />
        )}
        {state === "pending" ? "Signing out…" : "Sign out"}
      </button>
      {failed}
    </div>
  );
}
