import { z } from "zod";

import { DEFAULT_WEDDING_TIME_ZONE, isDateOnly, isValidTimeZone } from "@/lib/dates";

/**
 * Wedding creation (PRD 9.2, API_DESIGN §17). Shared by POST /api/wedding and
 * the onboarding form, so the browser shows the server's messages.
 * "Today or later" is checked by the service against the wedding's time zone
 * (DECISIONS #22); the form checks it too, for an instant message.
 */

export const NAME_MAX = 60;
export const TITLE_MAX = 100;
export const DESCRIPTION_MAX = 500;
export const ADDRESS_MAX = 200;

export const BRIDE_NAME_REQUIRED = "Enter the bride's name";
export const GROOM_NAME_REQUIRED = "Enter the groom's name";

const name = (message: string) =>
  z
    .string({ error: message })
    .trim()
    .min(1, message)
    .max(NAME_MAX, `Use ${NAME_MAX} characters or fewer`);

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use ${max} characters or fewer`)
    .optional()
    .transform((value) => (value ? value : undefined));

export const weddingDateSchema = z
  .string({ error: "Choose your wedding date" })
  .min(1, "Choose your wedding date")
  .refine(isDateOnly, "Choose a valid date");

/** Location (DATABASE_DESIGN §13). Onboarding sends the typed city as `formattedAddress`. */
export const locationSchema = z.strictObject({
  formattedAddress: z
    .string({ error: "Enter your city" })
    .trim()
    .min(1, "Enter your city")
    .max(ADDRESS_MAX, `Use ${ADDRESS_MAX} characters or fewer`),
  city: optionalText(100),
  state: optionalText(100),
  country: optionalText(100),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  googlePlaceId: optionalText(300),
});

export const createWeddingSchema = z.strictObject({
  brideName: name(BRIDE_NAME_REQUIRED),
  groomName: name(GROOM_NAME_REQUIRED),
  weddingDate: weddingDateSchema,
  location: locationSchema,
  title: optionalText(TITLE_MAX),
  description: optionalText(DESCRIPTION_MAX),
  timeZone: z
    .string()
    .refine(isValidTimeZone, "Choose a valid time zone")
    .default(DEFAULT_WEDDING_TIME_ZONE),
});

export type CreateWeddingInput = z.input<typeof createWeddingSchema>;
export type CreateWeddingData = z.output<typeof createWeddingSchema>;

/**
 * An optional text that can be cleared: "" or null removes it (stored as
 * absent, so screens fall back to the default title). Left out = unchanged.
 */
const clearableText = (max: number) =>
  z
    .union([z.string().trim().max(max, `Use ${max} characters or fewer`), z.null()])
    .transform((value) => (value ? value : null))
    .optional();

/**
 * PATCH /api/wedding (API_DESIGN §18, PRD 9.25): any subset of the details.
 * The website slug, theme, gallery and livestream settings are not editable
 * here, and the wedding is never chosen by the client (DECISIONS #26).
 */
export const updateWeddingSchema = z
  .strictObject({
    brideName: name(BRIDE_NAME_REQUIRED).optional(),
    groomName: name(GROOM_NAME_REQUIRED).optional(),
    weddingDate: weddingDateSchema.optional(),
    location: locationSchema.optional(),
    title: clearableText(TITLE_MAX),
    description: clearableText(DESCRIPTION_MAX),
    /** Soft RSVP date shown on invitations; null clears (DECISIONS #35). */
    rsvpBy: z.string().refine(isDateOnly, "Choose a valid date").nullable().optional(),
  })
  .refine((input) => Object.values(input).some((value) => value !== undefined), {
    message: "Change at least one detail",
  });

export type UpdateWeddingInput = z.input<typeof updateWeddingSchema>;
export type UpdateWeddingData = z.output<typeof updateWeddingSchema>;

export const PAST_DATE_MESSAGE = "Choose a date from today onwards";

/** Default title shown in step 3 and wherever no title is set (DECISIONS #23). */
export function defaultWeddingTitle(brideName: string, groomName: string): string {
  return `${groomName.trim()} ❤️ ${brideName.trim()}`;
}

/** API_DESIGN §17 response. */
export type CreatedWedding = {
  id: string;
  brideName: string;
  groomName: string;
  weddingDate: string;
  website: { slug: string };
};

/** API_DESIGN §18 response. Never includes the gallery token. */
export type WeddingDetails = {
  id: string;
  brideName: string;
  groomName: string;
  title: string | null;
  description: string | null;
  weddingDate: string;
  rsvpBy: string | null;
  timeZone: string;
  /** Only the parts that are set; `{}` if none. */
  location: Partial<z.output<typeof locationSchema>>;
  website: { slug: string; theme: string; isPublished: boolean; welcomeMessage: string | null };
  gallery: { isEnabled: boolean; guestUploadsEnabled: boolean };
  livestream: { youtubeUrl: string | null; isEnabled: boolean };
};
