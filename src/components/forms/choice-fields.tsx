"use client";

import { type ReactNode, useId } from "react";

import { Icon } from "@/components/icons";
import { cn } from "@/lib/cn";

/** Form controls shared by the Tasks and Guests panels. */

export function Select({
  label,
  value,
  onChange,
  error,
  note,
  action,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  note?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-xs font-medium tracking-[0.2px] text-fg-secondary">
          {label}
        </label>
        {action}
      </div>
      <div className="relative">
        <select
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className={cn(
            "min-h-tap w-full appearance-none rounded-lg border bg-surface pr-10 pl-4 text-base text-fg sm:text-sm",
            "focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none",
            error ? "border-error-fg" : "border-control-border",
          )}
        >
          {children}
        </select>
        <Icon
          name="expand"
          size={20}
          className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-fg-secondary"
        />
      </div>
      {error ? (
        <p id={`${id}-error`} className="flex items-start gap-1 text-xs font-medium text-error-fg">
          <Icon name="error" size={16} className="shrink-0" />
          {error}
        </p>
      ) : null}
      {note ? <Note>{note}</Note> : null}
    </div>
  );
}

export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string; dot?: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <span id={id} className="text-xs font-medium tracking-[0.2px] text-fg-secondary">
        {label}
      </span>
      <div role="radiogroup" aria-labelledby={id} className="grid grid-cols-3 gap-2">
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(option.value)}
              className={cn(
                "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border px-2 text-sm transition-colors",
                selected
                  ? "border-primary bg-primary-tint font-medium text-fg"
                  : "border-border bg-surface text-fg-secondary hover:text-fg",
              )}
            >
              {option.dot ? (
                <span aria-hidden="true" className={cn("size-2 rounded-full", option.dot)} />
              ) : null}
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function Note({ children }: { children: string }) {
  return (
    <p className="mt-1 flex items-start gap-1.5 rounded-lg bg-subtle px-3 py-2 text-xs text-fg-secondary">
      <Icon name="info" size={16} className="shrink-0 text-primary" />
      {children}
    </p>
  );
}
