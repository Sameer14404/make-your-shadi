/**
 * Wedding website slug (SYSTEM_DESIGN §27, DATABASE_DESIGN §18), bride first as
 * in API_DESIGN's example: `princi-akshay-14022027`. On collision a suffix is
 * added: `-2`, `-3`, … The slug never changes after creation.
 */

/** Lowercase ASCII words joined by hyphens; accents are stripped. */
export function slugPart(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 30)
    .replace(/-+$/g, "");
}

/** `2027-02-14` → `14022027` */
function dateSuffix(weddingDate: string): string {
  const [y, m, d] = weddingDate.split("-");
  return `${d}${m}${y}`;
}

export function baseSlug(brideName: string, groomName: string, weddingDate: string): string {
  // Names in non-Latin scripts produce no ASCII, so fall back to "wedding".
  const names = [slugPart(brideName), slugPart(groomName)].filter(Boolean);
  return [...(names.length > 0 ? names : ["wedding"]), dateSuffix(weddingDate)].join("-");
}

/** The first free slug: `base`, then `base-2`, `base-3`, … */
export function nextFreeSlug(base: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  if (!used.has(base)) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base}-${n}`;
    if (!used.has(candidate)) return candidate;
  }
}
