"use client";

import { type TextareaHTMLAttributes, useId } from "react";

import { Icon } from "@/components/icons";
import { cn } from "@/lib/cn";

/** Multi-line field in the same style as AuthField. */
export function TextAreaField({
  label,
  error,
  counter,
  className,
  ...props
}: Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "id"> & {
  label: string;
  error?: string;
  /** e.g. "86 / 500", shown to the right of the label. */
  counter?: string;
}) {
  const id = useId();
  const errorId = error ? `${id}-error` : undefined;
  const counterId = counter ? `${id}-counter` : undefined;
  return (
    <div className="flex flex-col gap-1 text-left">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-xs font-medium tracking-[0.2px] text-fg-secondary">
          {label}
        </label>
        {counter ? (
          <span id={counterId} className="text-xs text-fg-secondary tabular-nums">
            {counter}
          </span>
        ) : null}
      </div>
      <textarea
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={[errorId, counterId].filter(Boolean).join(" ") || undefined}
        className={cn(
          "w-full resize-none rounded-lg border bg-surface px-4 py-2 text-base text-fg sm:text-sm",
          "placeholder:text-fg-secondary focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none read-only:bg-subtle",
          error ? "border-error-fg" : "border-control-border",
          className,
        )}
        {...props}
      />
      {error ? (
        <p id={errorId} className="flex items-start gap-1 text-xs font-medium text-error-fg">
          <Icon name="error" size={16} />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
}
