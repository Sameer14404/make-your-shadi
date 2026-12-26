import type { CSSProperties } from "react";

import type { WebsiteTheme } from "@/modules/website/schemas";

/**
 * Colours of the three website themes, from the Stitch designs
 * (docs/design/website). The public site is the one place that uses
 * marigold, gold and maroon (DECISIONS #42); the app keeps its own palette.
 * Text pairs are AA (4.5:1) on their own backgrounds.
 */
type Palette = {
  page: string;
  card: string;
  soft: string;
  frame: string;
  line: string;
  heading: string;
  accent: string;
  text: string;
  muted: string;
  eyebrow: string;
  ornament: string;
  heroText: string;
  heroBg: string;
  button: string;
  buttonHover: string;
};

export const PALETTES: Record<WebsiteTheme, Palette> = {
  CLASSIC: {
    page: "#FDF8EE",
    card: "#FFFDF8",
    soft: "#FAF2E1",
    frame: "#D9B86C",
    line: "#E4CCA0",
    heading: "#6B1829",
    accent: "#8C2335",
    text: "#4D2A31",
    muted: "#7E3A47",
    eyebrow: "#86621A",
    ornament: "#C59B38",
    heroText: "#6B1829",
    heroBg: "#FFFDF8",
    button: "#6B1829",
    buttonHover: "#53111E",
  },
  ROYAL: {
    page: "#FFF8EC",
    card: "#FFF9EE",
    soft: "#FAF1E2",
    frame: "#C99A3B",
    line: "#F0CE7D",
    heading: "#4D0F1C",
    accent: "#7A1B2E",
    text: "#3B2226",
    muted: "#6B3A2E",
    eyebrow: "#7E5A14",
    ornament: "#C99A3B",
    heroText: "#FFF8EC",
    heroBg: "#4D0F1C",
    button: "#4D0F1C",
    buttonHover: "#3A0B15",
  },
  GARDEN: {
    page: "#FDF8F8",
    card: "#FFFFFF",
    soft: "#F2F7F3",
    frame: "#DFC7CC",
    line: "#CFE0D4",
    heading: "#344E3D",
    accent: "#7B4B57",
    text: "#2B2224",
    muted: "#5E5054",
    eyebrow: "#7B4B57",
    ornament: "#B88A96",
    heroText: "#344E3D",
    heroBg: "#F5E9EB",
    button: "#344E3D",
    buttonHover: "#28402F",
  },
};

/** CSS variables for a theme; components read them as `var(--w-…)`. */
export function themeStyle(theme: WebsiteTheme): CSSProperties {
  const p = PALETTES[theme];
  return {
    "--w-page": p.page,
    "--w-card": p.card,
    "--w-soft": p.soft,
    "--w-frame": p.frame,
    "--w-line": p.line,
    "--w-heading": p.heading,
    "--w-accent": p.accent,
    "--w-text": p.text,
    "--w-muted": p.muted,
    "--w-eyebrow": p.eyebrow,
    "--w-ornament": p.ornament,
    "--w-hero-text": p.heroText,
    "--w-hero-bg": p.heroBg,
    "--w-button": p.button,
    "--w-button-hover": p.buttonHover,
  } as CSSProperties;
}

/** Each kind of event gets its own colour, as in the design's timeline. */
export type EventTone = {
  bg: string;
  border: string;
  chipBg: string;
  chipText: string;
  title: string;
  icon: string;
};

const TONES: Record<string, EventTone> = {
  yellow: {
    bg: "#FEF8E2",
    border: "#E6B83A",
    chipBg: "#F9E396",
    chipText: "#6B4500",
    title: "#6B4500",
    icon: "#A86F00",
  },
  green: {
    bg: "#EFF6EC",
    border: "#7FA872",
    chipBg: "#D5E8CE",
    chipText: "#2C4E38",
    title: "#2C4E38",
    icon: "#4F7942",
  },
  rose: {
    bg: "#FCEFF2",
    border: "#D49AA5",
    chipBg: "#F6D9DF",
    chipText: "#7A2238",
    title: "#7A2238",
    icon: "#A8455C",
  },
  maroon: {
    bg: "#FAF2E1",
    border: "#B8865A",
    chipBg: "#F1DFC2",
    chipText: "#6B1829",
    title: "#6B1829",
    icon: "#8C2335",
  },
};

const TONE_BY_TYPE: Record<string, keyof typeof TONES> = {
  HALDI: "yellow",
  MEHENDI: "green",
  SANGEET: "rose",
  COCKTAIL: "rose",
  ROKA: "rose",
  ENGAGEMENT: "rose",
};

export function eventTone(type: string | null): EventTone {
  return TONES[TONE_BY_TYPE[type ?? ""] ?? "maroon"];
}

export function eventIcon(type: string | null) {
  switch (type) {
    case "HALDI":
      return "sun" as const;
    case "MEHENDI":
      return "leaf" as const;
    case "SANGEET":
    case "COCKTAIL":
      return "music" as const;
    case "WEDDING":
      return "temple" as const;
    case "RECEPTION":
      return "party" as const;
    case "ROKA":
    case "ENGAGEMENT":
      return "diamond" as const;
    default:
      return "sparkles" as const;
  }
}
