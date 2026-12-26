"use client";

import { type KeyboardEvent, type ReactNode, useEffect, useRef } from "react";

import { primaryClass, secondaryClass } from "@/components/onboarding/buttons";
import { cn } from "@/lib/cn";

/**
 * A calm confirmation dialog (Stitch "Discard Dialog" style). Focus starts on
 * the safe choice, Escape cancels, Tab stays inside, and focus returns afterwards.
 */
export function ConfirmDialog({
  title,
  body,
  cancelLabel,
  confirmLabel,
  onCancel,
  onConfirm,
  confirmDisabled,
  wide,
  children,
}: {
  title: string;
  body: string;
  cancelLabel: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
  /** Greys out the confirm button, e.g. until a choice actually changes. */
  confirmDisabled?: boolean;
  /** 560px instead of 440px, for dialogs with more content. */
  wide?: boolean;
  /** Extra content under the body, such as a picker. */
  children?: ReactNode;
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
      onCancel();
      return;
    }
    if (event.key !== "Tab") return;
    const buttons = dialogRef.current?.querySelectorAll<HTMLButtonElement>(
      "button:not([disabled]):not([tabindex='-1'])",
    );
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
        aria-labelledby="confirm-title"
        aria-describedby="confirm-body"
        onKeyDown={onKeyDown}
        className={cn(
          "flex max-h-[calc(100dvh-2rem)] w-full flex-col gap-6 overflow-y-auto rounded-xl border border-border bg-surface p-6",
          wide ? "max-w-[560px]" : "max-w-[440px]",
        )}
      >
        <div className="flex flex-col gap-1">
          <h2 id="confirm-title" className="text-xl font-semibold">
            {title}
          </h2>
          <p id="confirm-body" className="text-pretty text-fg-secondary">
            {body}
          </p>
        </div>
        {children}
        {/* Mobile stacks the confirm button on top; desktop puts it on the right. */}
        <div className="flex flex-col-reverse gap-2 lg:flex-row lg:justify-end">
          <button
            ref={keepRef}
            type="button"
            onClick={onCancel}
            className={cn(secondaryClass, "lg:w-auto lg:px-6")}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={confirmDisabled}
            className={cn(
              primaryClass,
              "disabled:cursor-not-allowed disabled:bg-primary disabled:opacity-50",
              "lg:w-auto lg:px-6",
            )}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/** "Discard unsaved changes?" on the Wedding details page. */
export function DiscardDialog({
  onKeepEditing,
  onDiscard,
}: {
  onKeepEditing: () => void;
  onDiscard: () => void;
}) {
  return (
    <ConfirmDialog
      title="Discard unsaved changes?"
      body="You have unsaved edits to your wedding details. If you leave now, your changes won't be saved."
      cancelLabel="Keep editing"
      confirmLabel="Discard changes"
      onCancel={onKeepEditing}
      onConfirm={onDiscard}
    />
  );
}
