"use client";

import type { ReactNode } from "react";

import { Icon } from "@/components/icons";
import { Spinner } from "@/components/ui/spinner";

/** The design's full-width primary button, with loading and "Try again" states. */
export function SubmitButton({
  pending,
  pendingLabel,
  retry,
  children,
}: {
  pending: boolean;
  pendingLabel: string;
  retry: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="submit"
      aria-disabled={pending || undefined}
      className="mt-1 inline-flex min-h-tap w-full items-center justify-center gap-1 rounded-lg bg-primary px-6 text-sm font-medium text-on-primary transition-colors duration-150 hover:bg-primary-hover active:bg-primary-pressed aria-disabled:cursor-wait aria-disabled:opacity-80"
    >
      {pending ? (
        <>
          <Spinner size="sm" label={null} />
          <span>{pendingLabel}</span>
        </>
      ) : retry ? (
        <>
          <Icon name="refresh" size={20} />
          <span>Try again</span>
        </>
      ) : (
        children
      )}
    </button>
  );
}
