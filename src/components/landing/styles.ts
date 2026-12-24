/*
 * Shared class lists for the landing page. Radii follow the Stitch design:
 * 8px for buttons and small tiles (rounded-lg), 12px for cards (rounded-xl),
 * 16px for large frames (rounded-2xl).
 */
export const primaryLink =
  "inline-flex min-h-tap items-center justify-center gap-2 rounded-lg bg-primary px-6 py-2 text-sm font-medium text-on-primary transition-colors duration-150 hover:bg-fg";

export const secondaryLink =
  "inline-flex min-h-tap items-center justify-center gap-2 rounded-lg border border-border bg-surface/80 px-6 py-2 text-sm font-medium text-fg backdrop-blur-md transition-colors duration-150 hover:bg-subtle";

export const glassCard = "rounded-xl border border-border bg-surface/75 backdrop-blur-md";

export const sectionShell = "mx-auto w-full max-w-[1200px] px-5 sm:px-8";

export const iconTile = {
  primary: "bg-primary-tint text-fg",
  blush: "bg-blush text-on-blush",
} as const;
