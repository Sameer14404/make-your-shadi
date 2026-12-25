import type { ButtonHTMLAttributes, ReactNode } from "react";

import { Icon } from "@/components/icons";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/cn";

const base =
  "inline-flex min-h-tap w-full items-center justify-center gap-1 rounded-lg px-4 text-sm font-medium transition-colors duration-150";

export const primaryClass = cn(
  base,
  "bg-primary text-on-primary hover:bg-primary-hover active:bg-primary-pressed aria-disabled:cursor-wait aria-disabled:opacity-80",
);

export const secondaryClass = cn(
  base,
  "border border-control-border bg-surface text-fg hover:bg-subtle",
);

export function PrimaryButton({
  pending,
  pendingLabel,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  pending?: boolean;
  pendingLabel?: string;
  children: ReactNode;
}) {
  return (
    <button {...props} aria-disabled={pending || undefined} className={primaryClass}>
      {pending ? (
        <>
          <Spinner size="sm" label={null} />
          <span>{pendingLabel}</span>
        </>
      ) : (
        children
      )}
    </button>
  );
}

export function SecondaryButton(props: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...props} className={secondaryClass} />;
}

export function ArrowRight() {
  return <Icon name="arrowRight" size={18} />;
}
