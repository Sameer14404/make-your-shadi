import type { HTMLAttributes } from "react";

import { cn } from "@/lib/cn";

export type BadgeTone = "neutral" | "primary" | "blush" | "cocoa";

const TONES: Record<BadgeTone, string> = {
  neutral: "bg-subtle text-fg-secondary",
  primary: "bg-primary-tint text-primary",
  blush: "bg-blush text-on-blush",
  cocoa: "bg-subtle text-cocoa",
};

export type BadgeProps = HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone };

export function Badge({ tone = "neutral", className, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        TONES[tone],
        className,
      )}
      {...props}
    />
  );
}

export type Status = "done" | "inProgress" | "pending" | "declined" | "archived" | "error";

const STATUS_STYLES: Record<Status, string> = {
  done: "bg-done-bg text-done-fg",
  inProgress: "bg-progress-bg text-progress-fg",
  pending: "bg-pending-bg text-pending-fg",
  declined: "bg-declined-bg text-declined-fg",
  archived: "bg-declined-bg text-declined-fg",
  error: "bg-error-bg text-error-fg",
};

const STATUS_LABELS: Record<Status, string> = {
  done: "Done",
  inProgress: "In progress",
  pending: "Pending",
  declined: "Declined",
  archived: "Archived",
  error: "Error",
};

export type StatusChipProps = Omit<HTMLAttributes<HTMLSpanElement>, "children"> & {
  status: Status;
  /** Defaults to a generic label for the status. */
  label?: string;
};

/** Status is conveyed by text and a dot as well as colour. */
export function StatusChip({ status, label, className, ...props }: StatusChipProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap",
        STATUS_STYLES[status],
        className,
      )}
      {...props}
    >
      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
      {label ?? STATUS_LABELS[status]}
    </span>
  );
}
