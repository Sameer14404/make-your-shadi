import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

export type BannerTone = "info" | "success" | "error";

const TONES: Record<BannerTone, { box: string; icon: string }> = {
  info: { box: "bg-pending-bg text-pending-fg border-pending-fg/30", icon: "i" },
  success: { box: "bg-done-bg text-done-fg border-done-fg/30", icon: "✓" },
  error: { box: "bg-error-bg text-error-fg border-error-fg/30", icon: "!" },
};

export type BannerProps = {
  tone?: BannerTone;
  title?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
};

/** Errors are announced assertively (role="alert"); info and success politely. */
export function Banner({ tone = "info", title, children, action, className }: BannerProps) {
  const style = TONES[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn("flex items-start gap-3 rounded-xl border p-4", style.box, className)}
    >
      <span
        aria-hidden="true"
        className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border border-current text-xs font-bold"
      >
        {style.icon}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className="text-sm">{children}</div> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
