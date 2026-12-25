"use client";

import type { ReactNode } from "react";

import { Icon, type IconName } from "@/components/icons";
import { cn } from "@/lib/cn";

export type AuthBannerTone = "info" | "success" | "error";

const TONES: Record<AuthBannerTone, string> = {
  info: "border-border bg-pending-bg text-pending-fg",
  success: "border-border bg-done-bg text-done-fg",
  error: "border-error-fg bg-error-bg text-error-fg",
};

const DEFAULT_ICONS: Record<AuthBannerTone, IconName> = {
  info: "info",
  success: "check",
  error: "error",
};

/** The Stitch sign-in banners: icon, message and a dismiss button. */
export function AuthBanner({
  tone,
  icon,
  children,
  onDismiss,
}: {
  tone: AuthBannerTone;
  icon?: IconName;
  children: ReactNode;
  onDismiss?: () => void;
}) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex w-full items-center gap-2 rounded-xl border p-4 text-left text-sm",
        TONES[tone],
      )}
    >
      <Icon name={icon ?? DEFAULT_ICONS[tone]} size={20} />
      <p className="flex-1">{children}</p>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss message"
          className="-m-2 flex size-10 shrink-0 items-center justify-center rounded-lg hover:opacity-75"
        >
          <Icon name="close" size={18} />
        </button>
      ) : null}
    </div>
  );
}
