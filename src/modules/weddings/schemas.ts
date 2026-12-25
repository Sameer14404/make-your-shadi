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
  brideName: name("Enter the bride's name"),
  groomName: name("Enter the groom's name"),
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
  timeZone: string;
  location: z.output<typeof locationSchema> | Record<string, never>;
  website: { slug: string; theme: string; isPublished: boolean; welcomeMessage: string | null };
  gallery: { isEnabled: boolean; guestUploadsEnabled: boolean };
  livestream: { youtubeUrl: string | null; isEnabled: boolean };
};
