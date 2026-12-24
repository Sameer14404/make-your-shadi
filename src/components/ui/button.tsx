import type { ButtonHTMLAttributes, Ref } from "react";

import { cn } from "@/lib/cn";

import { Spinner } from "./spinner";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md";

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  fullWidth?: boolean;
  ref?: Ref<HTMLButtonElement>;
};

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "bg-primary text-on-primary hover:bg-primary-hover active:bg-primary-pressed disabled:hover:bg-primary",
  secondary:
    "border border-primary bg-surface text-primary hover:bg-primary-tint active:bg-primary-tint disabled:hover:bg-surface",
  ghost:
    "bg-transparent text-primary hover:bg-primary-tint active:bg-primary-tint disabled:hover:bg-transparent",
  danger:
    "bg-error-fg text-on-danger hover:opacity-90 active:opacity-80 disabled:hover:opacity-100",
};

// Both sizes keep the 48px minimum tap target; "sm" is visually lighter.
const SIZES: Record<ButtonSize, string> = {
  sm: "min-h-tap px-4 text-sm",
  md: "min-h-tap px-6 text-base",
};

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  fullWidth = false,
  disabled,
  type = "button",
  className,
  children,
  ref,
  ...props
}: ButtonProps) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-colors",
        "disabled:cursor-not-allowed disabled:opacity-60",
        VARIANTS[variant],
        SIZES[size],
        fullWidth && "w-full",
        className,
      )}
      {...props}
    >
      {loading ? <Spinner size="sm" label={null} /> : null}
      {children}
    </button>
  );
}
