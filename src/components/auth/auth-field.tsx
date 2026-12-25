"use client";

import { type InputHTMLAttributes, type ReactNode, type Ref, useId } from "react";

import { Icon } from "@/components/icons";
import { cn } from "@/lib/cn";

export type AuthFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "id"> & {
  label: string;
  hint?: string;
  error?: string;
  /** Rendered inside the input on the right, e.g. the show-password button. */
  trailing?: ReactNode;
  ref?: Ref<HTMLInputElement>;
};

/**
 * Text field in the Stitch sign-in style. Uses --control-border rather than the
 * design's light outline, which is below the 3:1 contrast inputs need (DECISIONS #12).
 */
export function AuthField({
  label,
  hint,
  error,
  trailing,
  className,
  ref,
  ...props
}: AuthFieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;

  return (
    <div className="flex flex-col gap-1 text-left">
      <label htmlFor={id} className="text-xs font-medium tracking-[0.2px] text-fg-secondary">
        {label}
      </label>
      <div className="relative">
        <input
          ref={ref}
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={[errorId, hintId].filter(Boolean).join(" ") || undefined}
          className={cn(
            "min-h-tap w-full rounded-lg border bg-surface px-4 text-base text-fg sm:text-sm",
            "placeholder:text-fg-secondary focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none",
            "read-only:bg-subtle",
            error ? "border-error-fg" : "border-control-border",
            trailing ? "pr-12" : null,
            className,
          )}
          {...props}
        />
        {trailing ? (
          <div className="absolute inset-y-0 right-0 flex items-center">{trailing}</div>
        ) : null}
      </div>
      {error ? (
        <p id={errorId} className="flex items-start gap-1 text-xs font-medium text-error-fg">
          <Icon name="error" size={16} />
          <span>{error}</span>
        </p>
      ) : null}
      {hint && !error ? (
        <p id={hintId} className="text-xs text-fg-secondary">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
