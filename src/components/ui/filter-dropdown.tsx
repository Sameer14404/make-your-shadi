"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Icon } from "@/components/icons";
import { cn } from "@/lib/cn";

export type FilterOption = { value: string; label: string };

/**
 * A filter dropdown in our own theme. The browser's native <select> list
 * can't be styled, so its pop-up never matched the app; this draws the list
 * itself as an accessible listbox (arrow keys, Enter, Escape, Home/End).
 */
export function FilterDropdown({
  label,
  any,
  value,
  onChange,
  options,
  ariaLabel,
  className,
}: {
  /** Shown on the button, e.g. "Status". */
  label: string;
  /** The "no filter" choice, e.g. "All" or "Anyone". */
  any: string;
  value: string;
  onChange: (value: string) => void;
  options: FilterOption[];
  /** Accessible name; defaults to the label. */
  ariaLabel?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [placement, setPlacement] = useState({ up: false, alignRight: false });
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const listId = useId();

  const choices: FilterOption[] = [{ value: "", label: any }, ...options];
  const selected = options.find((option) => option.value === value);

  // Close on a tap outside.
  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  // Place the list where it fits (before paint, so it never jumps), then focus it.
  useLayoutEffect(() => {
    if (!open || !buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    const height = Math.min(320, choices.length * 44 + 8);
    setPlacement({
      up: window.innerHeight - rect.bottom < height + 16 && rect.top > height + 16,
      alignRight: rect.left + 224 > window.innerWidth - 8,
    });
    listRef.current?.focus();
  }, [open, choices.length]);

  useEffect(() => {
    if (!open) return;
    listRef.current
      ?.querySelector<HTMLElement>(`[data-index="${active}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  function openList() {
    setActive(
      Math.max(
        0,
        choices.findIndex((choice) => choice.value === value),
      ),
    );
    setOpen(true);
  }

  function choose(next: string) {
    setOpen(false);
    buttonRef.current?.focus();
    if (next !== value) onChange(next);
  }

  function onListKey(event: React.KeyboardEvent) {
    const last = choices.length - 1;
    const moves: Record<string, number> = {
      ArrowDown: Math.min(last, active + 1),
      ArrowUp: Math.max(0, active - 1),
      Home: 0,
      End: last,
    };
    if (event.key in moves) {
      event.preventDefault();
      setActive(moves[event.key]!);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      choose(choices[active]!.value);
    } else if (event.key === "Escape" || event.key === "Tab") {
      if (event.key === "Escape") event.preventDefault();
      setOpen(false);
      buttonRef.current?.focus();
    }
  }

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={`${ariaLabel ?? label}: ${selected?.label ?? any}`}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            openList();
          }
        }}
        className={cn(
          "inline-flex min-h-11 w-full items-center gap-1 rounded-lg border pr-2 pl-3 text-left text-sm transition-colors focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none",
          selected
            ? "border-primary bg-primary-tint text-fg"
            : "border-control-border bg-surface text-fg-secondary hover:bg-subtle",
        )}
      >
        <span className="min-w-0 flex-1 truncate">
          {selected ? (
            <>
              <span className="hidden text-fg-secondary sm:inline">{label}: </span>
              {selected.label}
            </>
          ) : (
            label
          )}
        </span>
        <Icon
          name="expand"
          size={18}
          className={cn("shrink-0 text-fg-secondary transition-transform", open && "rotate-180")}
        />
      </button>
      {open ? (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          tabIndex={-1}
          aria-label={ariaLabel ?? label}
          aria-activedescendant={`${listId}-${active}`}
          onKeyDown={onListKey}
          className={cn(
            "absolute z-30 max-h-80 w-56 overflow-y-auto rounded-lg border border-control-border bg-surface p-1 shadow-xl ring-1 ring-fg/5 focus:outline-none",
            placement.up ? "bottom-full mb-1" : "top-full mt-1",
            placement.alignRight ? "right-0" : "left-0",
          )}
        >
          {choices.map((choice, index) => {
            const isSelected = choice.value === value;
            return (
              <li
                key={choice.value || "__any"}
                id={`${listId}-${index}`}
                data-index={index}
                role="option"
                aria-selected={isSelected}
                onPointerMove={() => setActive(index)}
                onClick={() => choose(choice.value)}
                className={cn(
                  "flex min-h-11 cursor-pointer items-center gap-2 rounded-md px-3 text-sm",
                  index === active && "bg-subtle",
                  isSelected ? "font-medium text-primary" : "text-fg",
                )}
              >
                <span className="min-w-0 flex-1 truncate">{choice.label}</span>
                {isSelected ? <Icon name="tick" size={18} className="shrink-0" /> : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
