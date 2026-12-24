import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

/**
 * Enforces WCAG AA for the documented token pairings, in both colour schemes,
 * by reading the `light-dark()` tokens straight from globals.css.
 */
const css = readFileSync(
  fileURLToPath(new URL("../../src/app/globals.css", import.meta.url)),
  "utf8",
);

type Theme = "light" | "dark";

/** Extracts `--name: #hex` declarations from the first `{ … }` block after `marker`. */
function block(marker: string): Record<string, string> {
  const start = css.indexOf(marker);
  if (start < 0) throw new Error(`Marker not found: ${marker}`);
  const open = css.indexOf("{", start);
  let depth = 0;
  let end = open;
  for (; end < css.length; end++) {
    if (css[end] === "{") depth++;
    if (css[end] === "}" && --depth === 0) break;
  }
  const body = css.slice(open, end);
  return Object.fromEntries(
    [...body.matchAll(/--([\w-]+):\s*(#[\da-f]{6})\s*;/gi)].map((m) => [m[1], m[2].toLowerCase()]),
  );
}

const tokens: Record<Theme, Record<string, string>> = {
  light: block(':root,\n[data-theme="light"]'),
  dark: block("/* tokens:dark */"),
};
const darkMedia = block("/* tokens:dark-media */");

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const channel = parseInt(hex.slice(i, i + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const TEXT = 4.5; // normal text
const UI = 3; // large text and UI components (WCAG 1.4.3 / 1.4.11)

const PAIRS: [fg: string, bg: string, min: number][] = [
  ["fg", "background", TEXT],
  ["fg", "surface", TEXT],
  ["fg", "subtle", TEXT],
  ["fg-secondary", "background", TEXT],
  ["fg-secondary", "surface", TEXT],
  ["fg-secondary", "subtle", TEXT],
  ["primary", "background", TEXT],
  ["primary", "surface", TEXT],
  ["primary", "primary-tint", TEXT],
  ["on-primary", "primary", TEXT],
  ["on-primary", "primary-hover", TEXT],
  ["on-primary", "primary-pressed", TEXT],
  ["on-blush", "blush", TEXT],
  ["cocoa", "background", TEXT],
  ["cocoa", "subtle", TEXT],
  ["surface", "cocoa", TEXT],
  ["status-done-fg", "status-done-bg", TEXT],
  ["status-progress-fg", "status-progress-bg", TEXT],
  ["status-pending-fg", "status-pending-bg", TEXT],
  ["status-declined-fg", "status-declined-bg", TEXT],
  ["status-error-fg", "status-error-bg", TEXT],
  ["status-error-fg", "surface", TEXT],
  ["on-danger", "status-error-fg", TEXT],
  ["fg-secondary", "primary-tint", TEXT],
  ["fg", "primary-tint", TEXT],
  ["cocoa", "surface", TEXT],
  ["control-border", "surface", UI],
  ["control-border", "background", UI],
  ["fg-muted", "background", UI],
  ["fg-muted", "surface", UI],
  ["primary", "background", UI],
];

describe("design tokens", () => {
  it("parses every token for both themes", () => {
    expect(Object.keys(tokens.light).length).toBeGreaterThan(25);
    expect(Object.keys(tokens.dark)).toEqual(Object.keys(tokens.light));
  });

  it("keeps the OS-dark and forced-dark blocks identical", () => {
    expect(darkMedia).toEqual(tokens.dark);
  });

  it("uses the specified light palette", () => {
    expect(tokens.light).toMatchObject({
      background: "#fbf7f5",
      surface: "#ffffff",
      subtle: "#f4edea",
      border: "#e8deda",
      fg: "#2b2224",
      "fg-secondary": "#6b5e61",
      "fg-muted": "#998c8f",
      primary: "#7d5a68",
      "primary-hover": "#8e6677",
      "primary-pressed": "#664955",
      "primary-tint": "#efe3e7",
      blush: "#d9c2c6",
      cocoa: "#6f4e43",
      "status-error-fg": "#9b2f45",
    });
  });

  for (const theme of ["light", "dark"] as const) {
    describe(`${theme} theme contrast`, () => {
      it.each(PAIRS)("%s on %s ≥ %d:1", (fg, bg, min) => {
        expect(tokens[theme][fg], fg).toBeDefined();
        expect(tokens[theme][bg], bg).toBeDefined();
        expect(contrast(tokens[theme][fg], tokens[theme][bg])).toBeGreaterThanOrEqual(min);
      });
    });
  }
});
