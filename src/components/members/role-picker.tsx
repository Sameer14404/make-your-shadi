"use client";

import { type KeyboardEvent, useRef } from "react";

import { cn } from "@/lib/cn";
import { ROLE_DESCRIPTIONS, ROLE_LABELS, type Role } from "@/modules/memberships/roles";

/** Manager / Admin segmented control (a radio group: arrow keys move the choice). */
export function RolePicker({
  value,
  onChange,
  disabled,
  idPrefix = "role",
}: {
  value: Role;
  onChange: (role: Role) => void;
  disabled?: boolean;
  /** Keeps ids unique when two pickers are on the page (invite form + dialog). */
  idPrefix?: string;
}) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const order: Role[] = ["MANAGER", "ADMIN"];

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    const next = order[(order.indexOf(value) + 1) % order.length];
    onChange(next);
    refs.current[order.indexOf(next)]?.focus();
  }

  return (
    <div className="flex flex-col gap-1">
      <span
        id={`${idPrefix}-label`}
        className="text-xs font-medium tracking-[0.2px] text-fg-secondary"
      >
        Role
      </span>
      <div
        role="radiogroup"
        aria-labelledby={`${idPrefix}-label`}
        aria-describedby={`${idPrefix}-helper`}
        onKeyDown={onKeyDown}
        className="grid grid-cols-2 gap-1 rounded-lg border border-control-border bg-subtle p-1"
      >
        {order.map((role, index) => {
          const selected = role === value;
          return (
            <button
              key={role}
              ref={(el) => {
                refs.current[index] = el;
              }}
              type="button"
              role="radio"
              aria-checked={selected}
              tabIndex={selected ? 0 : -1}
              disabled={disabled}
              onClick={() => onChange(role)}
              className={cn(
                "inline-flex min-h-11 items-center justify-center rounded-md text-sm font-medium transition-colors",
                selected ? "bg-primary-tint text-fg" : "text-fg-secondary hover:text-fg",
              )}
            >
              {ROLE_LABELS[role]}
            </button>
          );
        })}
      </div>
      <p id={`${idPrefix}-helper`} className="text-xs text-pretty text-fg-secondary">
        {ROLE_DESCRIPTIONS[value]}
      </p>
    </div>
  );
}
