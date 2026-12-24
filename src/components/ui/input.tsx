"use client";

import { type InputHTMLAttributes, type Ref, useId } from "react";

import { cn } from "@/lib/cn";

export type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "id"> & {
  label: string;
  hint?: string;
  error?: string;
  id?: string;
  ref?: Ref<HTMLInputElement>;
};

export function Input({ label, hint, error, id, required, className, ref, ...props }: InputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-sm font-medium text-fg">
        {label}
        {required ? (
          <span className="text-fg-secondary" aria-hidden="true">
            {" "}
            *
          </span>
        ) : null}
      </label>
      <input
        ref={ref}
        id={inputId}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn(
          "min-h-tap w-full rounded-xl border bg-surface px-4 text-base text-fg",
          "placeholder:text-fg-secondary",
          "disabled:cursor-not-allowed disabled:bg-subtle disabled:text-fg-secondary",
          error ? "border-2 border-error-fg" : "border-control-border",
          className,
        )}
        {...props}
      />
      {hint ? (
        <p id={hintId} className="text-sm text-fg-secondary">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="text-sm font-medium text-error-fg">
          {error}
        </p>
      ) : null}
    </div>
  );
}
