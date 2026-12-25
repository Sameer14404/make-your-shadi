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

/**
 * The Stitch banners: icon, message, a dismiss button, and optionally an
 * action under the message (the "Try again" of the wedding details screens).
 */
export function AuthBanner({
  tone,
  icon,
  children,
  onDismiss,
  action,
}: {
  tone: AuthBannerTone;
  icon?: IconName;
  children: ReactNode;
  onDismiss?: () => void;
  action?: ReactNode;
}) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex w-full flex-col gap-3 rounded-xl border p-4 text-left text-sm",
        TONES[tone],
      )}
    >
      <div className="flex items-center gap-2">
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
      {action}
    </div>
  );
}
