/** Small display helpers for the members page. Pure, so server and browser agree. */

/** "Akshay Saini" → "AS"; one name → its first two letters. */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** "12 Dec 2026", in the wedding's time zone. */
export function formatJoined(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone,
  }).format(new Date(iso));
}

/** "Expires in 6 days" / "Expires tomorrow" / "Expires today". */
export function expiryLabel(expiresAtIso: string, nowIso: string): string {
  const ms = new Date(expiresAtIso).getTime() - new Date(nowIso).getTime();
  const days = Math.floor(ms / 86_400_000);
  if (days >= 2) return `Expires in ${days} days`;
  if (days === 1) return "Expires tomorrow";
  return "Expires today";
}
