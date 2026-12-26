import type { IconName } from "@/components/icons";
import {
  VENDOR_CATEGORIES,
  VENDOR_CATEGORY_LABELS,
  type VendorCategory,
} from "@/modules/vendors/schemas";

/** Small icon per category (Stitch "Vendors — My Vendors"). */
export const VENDOR_ICONS: Record<VendorCategory, IconName> = {
  PHOTOGRAPHER: "camera",
  VIDEOGRAPHER: "video",
  VENUE: "pin",
  CATERER: "restaurant",
  DECORATOR: "florist",
  DJ: "music",
  MAKEUP_ARTIST: "makeup",
  MEHENDI_ARTIST: "flower",
  PANDIT: "pray",
  CHOREOGRAPHER: "dance",
  FLORIST: "florist",
  WEDDING_PLANNER: "planner",
  TRANSPORT: "directions",
  OTHER: "store",
};

export const VENDOR_CATEGORY_OPTIONS = VENDOR_CATEGORIES.map((value) => ({
  value,
  label: VENDOR_CATEGORY_LABELS[value],
}));

/** tel: link from a stored number. */
export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;

/** "lensandlight.in" from "https://www.lensandlight.in/". */
export function websiteLabel(url: string): string {
  try {
    const { hostname, pathname } = new URL(url);
    const host = hostname.replace(/^www\./, "");
    return pathname && pathname !== "/" ? `${host}${pathname}` : host;
  } catch {
    return url;
  }
}

/** Only http(s) links are rendered as links. */
export function safeHref(url: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

/** "4.8 (212)" */
export const ratingText = (rating: number, count: number | null) =>
  `${rating.toFixed(1)}${count != null ? ` (${count.toLocaleString("en-IN")})` : ""}`;
