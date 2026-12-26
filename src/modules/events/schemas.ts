import { z } from "zod";

/**
 * Wedding events (PRD 9.5, DATABASE_DESIGN §31–35, API_DESIGN §29–33,
 * DECISIONS #31). Times travel as ISO instants with an explicit offset; the
 * form converts from the wedding's time zone.
 */

export const EVENT_TYPES = [
  "ROKA",
  "ENGAGEMENT",
  "MEHENDI",
  "HALDI",
  "SANGEET",
  "COCKTAIL",
  "WEDDING",
  "RECEPTION",
  "CUSTOM",
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export const EVENT_TYPE_LABELS: Record<EventType, string> = {
  ROKA: "Roka",
  ENGAGEMENT: "Engagement",
  MEHENDI: "Mehendi",
  HALDI: "Haldi",
  SANGEET: "Sangeet",
  COCKTAIL: "Cocktail",
  WEDDING: "Wedding",
  RECEPTION: "Reception",
  CUSTOM: "Custom",
};

/** "Theme & decor" shortcuts from the Stitch design (DECISIONS #31). */
export const THEME_PRESETS = [
  { label: "Haldi & Marigold", icon: "flower" },
  { label: "Sage & Botanical", icon: "leaf" },
  { label: "Lavender Night", icon: "music" },
  { label: "Mauve & Roses", icon: "heart" },
] as const;

export const EVENT_NAME_MAX = 100;
export const EVENT_TEXT_MAX = 200;
export const EVENT_DESCRIPTION_MAX = 1000;

export const EVENT_NAME_REQUIRED = "Enter the event name";
export const END_AFTER_START = "End time must be after the start time";
export const ARCHIVED_READ_ONLY = "This event is archived and can't be changed.";

const instant = z.iso.datetime({ offset: true, error: "Enter a valid date and time" });

const eventName = z
  .string({ error: EVENT_NAME_REQUIRED })
  .trim()
  .min(1, EVENT_NAME_REQUIRED)
  .max(EVENT_NAME_MAX, `Use ${EVENT_NAME_MAX} characters or fewer`);

/** Optional on create: blank means "not set". */
const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use ${max} characters or fewer`)
    .optional()
    .transform((value) => (value ? value : undefined));

/** On update: "" or null clears the field. */
const clearable = (max: number) =>
  z
    .union([z.string().trim().max(max, `Use ${max} characters or fewer`), z.null()])
    .transform((value) => (value ? value : null))
    .optional();

const endAfterStart = (input: { startsAt?: string; endsAt?: string | null }) =>
  !input.startsAt || !input.endsAt || new Date(input.endsAt) > new Date(input.startsAt);

export const createEventSchema = z
  .strictObject({
    name: eventName,
    type: z.enum(EVENT_TYPES, { error: "Choose an event type" }).optional(),
    startsAt: instant,
    endsAt: instant.nullable().optional(),
    venueName: text(EVENT_TEXT_MAX),
    address: text(EVENT_TEXT_MAX),
    description: text(EVENT_DESCRIPTION_MAX),
    dressCode: text(EVENT_TEXT_MAX),
    theme: text(EVENT_TEXT_MAX),
  })
  .refine(endAfterStart, { message: END_AFTER_START, path: ["endsAt"] });
export type CreateEventInput = z.input<typeof createEventSchema>;
export type CreateEventData = z.output<typeof createEventSchema>;

export const updateEventSchema = z
  .strictObject({
    /** The version the form loaded; a newer saved version means a clash (409 CONFLICT). */
    version: z.number().int().min(0).optional(),
    name: eventName.optional(),
    type: z.enum(EVENT_TYPES, { error: "Choose an event type" }).nullable().optional(),
    startsAt: instant.optional(),
    endsAt: instant.nullable().optional(),
    venueName: clearable(EVENT_TEXT_MAX),
    address: clearable(EVENT_TEXT_MAX),
    description: clearable(EVENT_DESCRIPTION_MAX),
    dressCode: clearable(EVENT_TEXT_MAX),
    theme: clearable(EVENT_TEXT_MAX),
  })
  .refine(
    (input) =>
      Object.entries(input).some(([key, value]) => key !== "version" && value !== undefined),
    {
      message: "Change at least one detail",
    },
  )
  .refine(endAfterStart, { message: END_AFTER_START, path: ["endsAt"] });
export type UpdateEventInput = z.input<typeof updateEventSchema>;
export type UpdateEventData = z.output<typeof updateEventSchema>;

export const listEventsQuerySchema = z.strictObject({
  includeArchived: z
    .enum(["true", "false"])
    .optional()
    .transform((value) => value === "true"),
  from: instant.optional(),
  to: instant.optional(),
});

/** What the API and pages see. */
export type EventView = {
  id: string;
  name: string;
  type: EventType | null;
  startsAt: string;
  endsAt: string | null;
  venueName: string | null;
  address: string | null;
  description: string | null;
  dressCode: string | null;
  theme: string | null;
  archivedAt: string | null;
  /** Changes on every save; sent back with edits to catch clashes. */
  version: number;
};
