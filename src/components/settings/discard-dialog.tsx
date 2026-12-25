"use client";

import { type KeyboardEvent, useEffect, useRef } from "react";

import { primaryClass, secondaryClass } from "@/components/onboarding/buttons";
import { cn } from "@/lib/cn";

/**
 * "Discard unsaved changes?" (Stitch Discard Dialog). Focus starts on the safe
 * choice, Escape keeps editing, Tab stays inside, and focus returns afterwards.
 */
export function DiscardDialog({
  onKeepEditing,
  onDiscard,
}: {
  onKeepEditing: () => void;
  onDiscard: () => void;
}) {
  const keepRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    keepRef.current?.focus();
    return () => previous?.focus?.();
  }, []);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      onKeepEditing();
      return;
    }
    if (event.key !== "Tab") return;
    const buttons = dialogRef.current?.querySelectorAll<HTMLButtonElement>("button");
    if (!buttons || buttons.length === 0) return;
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-fg/40 p-4 backdrop-blur-[2px]">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="discard-title"
        aria-describedby="discard-body"
        onKeyDown={onKeyDown}
        className="flex w-full max-w-[440px] flex-col gap-6 rounded-xl border border-border bg-surface p-6"
      >
        <div className="flex flex-col gap-1">
          <h2 id="discard-title" className="text-xl font-semibold">
            Discard unsaved changes?
          </h2>
          <p id="discard-body" className="text-pretty text-fg-secondary">
            You have unsaved edits to your wedding details. If you leave now, your changes
            won&apos;t be saved.
          </p>
        </div>
        {/* Mobile stacks "Discard changes" on top; desktop puts it on the right. */}
        <div className="flex flex-col-reverse gap-2 lg:flex-row lg:justify-end">
          <button
            ref={keepRef}
            type="button"
            onClick={onKeepEditing}
            className={cn(secondaryClass, "lg:w-auto lg:px-6")}
          >
            Keep editing
          </button>
          <button
            type="button"
            onClick={onDiscard}
            className={cn(primaryClass, "lg:w-auto lg:px-6")}
          >
            Discard changes
          </button>
        </div>
      </div>
    </div>
  );
}
