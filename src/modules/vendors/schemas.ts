import { z } from "zod";

import { objectIdSchema } from "@/lib/object-id";

/**
 * Vendors and vendor discovery (PRD 9.16–9.17, DATABASE_DESIGN §49–54,
 * API_DESIGN §59–66, DECISIONS #40). Discovery only: no booking or payments.
 */

export const VENDOR_CATEGORIES = [
  "PHOTOGRAPHER",
  "VIDEOGRAPHER",
  "VENUE",
  "CATERER",
  "DECORATOR",
  "DJ",
  "MAKEUP_ARTIST",
  "MEHENDI_ARTIST",
  "PANDIT",
  "CHOREOGRAPHER",
  "FLORIST",
  "WEDDING_PLANNER",
  "TRANSPORT",
  "OTHER",
] as const;
export type VendorCategory = (typeof VENDOR_CATEGORIES)[number];

export const VENDOR_CATEGORY_LABELS: Record<VendorCategory, string> = {
  PHOTOGRAPHER: "Photographer",
  VIDEOGRAPHER: "Videographer",
  VENUE: "Venue",
  CATERER: "Caterer",
  DECORATOR: "Decorator",
  DJ: "DJ",
  MAKEUP_ARTIST: "Makeup artist",
  MEHENDI_ARTIST: "Mehendi artist",
  PANDIT: "Pandit",
  CHOREOGRAPHER: "Choreographer",
  FLORIST: "Florist",
  WEDDING_PLANNER: "Wedding planner",
  TRANSPORT: "Transport",
  OTHER: "Other",
};

/** What a discovery search looks for, per category (DECISIONS #40). */
export const DISCOVERY_QUERIES: Partial<Record<VendorCategory, { label: string; query: string }>> =
  {
    PHOTOGRAPHER: { label: "Photographers", query: "wedding photographers" },
    VIDEOGRAPHER: { label: "Videographers", query: "wedding videographers" },
    VENUE: { label: "Venues", query: "wedding venues and banquet halls" },
    CATERER: { label: "Caterers", query: "wedding caterers" },
    MAKEUP_ARTIST: { label: "Makeup artists", query: "bridal makeup artists" },
    MEHENDI_ARTIST: { label: "Mehendi artists", query: "mehendi artists" },
    DECORATOR: { label: "Decorators", query: "wedding decorators" },
    FLORIST: { label: "Florists", query: "florists" },
    DJ: { label: "DJs", query: "wedding DJs" },
    PANDIT: { label: "Pandits", query: "pandit for wedding" },
    WEDDING_PLANNER: { label: "Wedding planners", query: "wedding planners" },
    CHOREOGRAPHER: { label: "Choreographers", query: "wedding choreographers" },
    TRANSPORT: { label: "Transport", query: "wedding car rental" },
  };

export const VENDOR_NAME_MAX = 120;
export const VENDOR_TEXT_MAX = 300;
export const VENDOR_NOTES_MAX = 1000;
export const VENDOR_EVENTS_MAX = 20;
export const MAX_AGREED_PAISE = 1_000_000_000_000;
export const VENDOR_PAGE_DEFAULT = 50;
export const VENDOR_PAGE_MAX = 100;

export const NAME_REQUIRED = "Please enter the vendor's name.";
export const EMAIL_INVALID = "Enter a valid email address.";
export const EVENT_NOT_AVAILABLE = "Choose this wedding's current events";
export const VENDOR_ALREADY_ADDED = "This vendor is already in your vendors.";
export const VENDOR_NOT_AVAILABLE = "Choose one of this wedding's current vendors";

const optionalText = (max: number, message = `Use ${max} characters or fewer`) =>
  z.string().trim().max(max, message);

const name = z
  .string({ error: NAME_REQUIRED })
  .trim()
  .min(1, NAME_REQUIRED)
  .max(VENDOR_NAME_MAX, `Use ${VENDOR_NAME_MAX} characters or fewer`);
const phone = optionalText(30).refine(
  (value) => value === "" || /^\+?[0-9 ()-]{6,20}$/.test(value),
  "Enter a valid phone number",
);
const email = z
  .string()
  .trim()
  .max(254)
  .refine((value) => value === "" || z.email().safeParse(value).success, EMAIL_INVALID);
const website = optionalText(VENDOR_TEXT_MAX).refine((value) => {
  if (value === "") return true;
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    return (url.protocol === "https:" || url.protocol === "http:") && url.hostname.includes(".");
  } catch {
    return false;
  }
}, "Enter a valid website");
const agreed = z
  .number({ error: "Enter a valid amount" })
  .int("Use whole paise")
  .min(0, "Enter a valid amount")
  .max(MAX_AGREED_PAISE, "That amount is too large")
  .nullable();
const eventIds = z
  .array(objectIdSchema)
  .max(VENDOR_EVENTS_MAX)
  .transform((ids) => [...new Set(ids)]);
const category = z.enum(VENDOR_CATEGORIES, { error: "Choose a category" });

/** Fields a member writes; "" clears a text field. */
const editable = {
  contactPerson: optionalText(VENDOR_NAME_MAX).optional(),
  phone: phone.optional(),
  email: email.optional(),
  address: optionalText(VENDOR_TEXT_MAX).optional(),
  website: website.optional(),
  totalAgreedCostPaise: agreed.optional(),
  eventIds: eventIds.optional(),
  notes: optionalText(VENDOR_NOTES_MAX).optional(),
};

export const createVendorSchema = z.strictObject({ name, category, ...editable });
export type CreateVendorInput = z.input<typeof createVendorSchema>;
export type CreateVendorData = z.output<typeof createVendorSchema>;

/** POST /api/vendors/from-place: Google fills whatever the member leaves out. */
export const vendorFromPlaceSchema = z.strictObject({
  googlePlaceId: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{10,300}$/, "Choose a result from the search"),
  category,
  name: name.optional(),
  ...editable,
});
export type VendorFromPlaceData = z.output<typeof vendorFromPlaceSchema>;

export const updateVendorSchema = z
  .strictObject({
    version: z.number().int().min(0).optional(),
    name: name.optional(),
    category: category.optional(),
    ...editable,
    /** false restores an archived vendor. */
    archived: z.literal(false).optional(),
  })
  .refine(
    (input) =>
      Object.entries(input).some(([key, value]) => key !== "version" && value !== undefined),
    { message: "Change at least one detail" },
  );
export type UpdateVendorData = z.output<typeof updateVendorSchema>;

export const listVendorsQuerySchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(VENDOR_PAGE_MAX).default(VENDOR_PAGE_DEFAULT),
  category: category.optional(),
  search: z.string().trim().max(120).optional(),
  includeArchived: z
    .enum(["true", "false"])
    .optional()
    .transform((value) => value === "true"),
});
export type ListVendorsQuery = z.output<typeof listVendorsQuerySchema>;

export const discoverySearchQuerySchema = z
  .strictObject({
    category: category.optional(),
    query: z.string().trim().max(100).optional(),
    /** Another city or area for this search only (DECISIONS #40). */
    near: z.string().trim().max(120).optional(),
    pageToken: z.string().trim().max(2000).optional(),
  })
  .refine((input) => input.category || input.query, {
    message: "Choose a category or type what you're looking for",
    path: ["category"],
  });
export type DiscoverySearchQuery = z.output<typeof discoverySearchQuerySchema>;

export type VendorEventOption = { id: string; name: string; startsAt: string };

export type VendorView = {
  id: string;
  name: string;
  category: VendorCategory;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  website: string | null;
  totalAgreedCostPaise: number | null;
  /** Sum of expenses linked to this vendor. */
  spentPaise: number;
  events: { id: string; name: string }[];
  notes: string | null;
  source: "MANUAL" | "GOOGLE_PLACES";
  googlePlaceId: string | null;
  archivedAt: string | null;
  createdAt: string;
  version: number;
};

export type DiscoveryResult = {
  googlePlaceId: string;
  name: string;
  rating: number | null;
  ratingCount: number | null;
  address: string | null;
  phone: string | null;
  website: string | null;
  mapsUrl: string | null;
  /** Kilometres from the wedding's place, when both are known. */
  distanceKm: number | null;
  inMyVendors: boolean;
};

export type DiscoveryPage = {
  data: DiscoveryResult[];
  nextPageToken: string | null;
  /** "Wedding photographers near Dehradun, Uttarakhand". */
  heading: string;
  near: string;
};
