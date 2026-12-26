import { isDateOnly, utcToZoned, zonedToUtc } from "@/lib/dates";
import {
  END_AFTER_START,
  EVENT_DESCRIPTION_MAX,
  EVENT_NAME_MAX,
  EVENT_NAME_REQUIRED,
  EVENT_TEXT_MAX,
  EVENT_TYPE_LABELS,
  type EventType,
  type EventView,
} from "@/modules/events/schemas";

/**
 * The Add/Edit event form (Stitch "Events — Add & Edit"): local date and
 * times in the wedding's time zone, converted to UTC instants for the API.
 */

export type EventFormValues = {
  type: EventType | null;
  name: string;
  date: string;
  startTime: string;
  endTime: string;
  venueName: string;
  address: string;
  dressCode: string;
  theme: string;
  description: string;
};

export type EventFormField = keyof EventFormValues;
export type EventFormErrors = Partial<Record<EventFormField, string>>;

const TEXT_FIELDS = ["venueName", "address", "dressCode", "theme", "description"] as const;

export function emptyEventForm(type: EventType | null = null, date = ""): EventFormValues {
  return {
    type,
    name: type && type !== "CUSTOM" ? EVENT_TYPE_LABELS[type] : "",
    date,
    startTime: "",
    endTime: "",
    venueName: "",
    address: "",
    dressCode: "",
    theme: "",
    description: "",
  };
}

export function formFromEvent(event: EventView, timeZone: string): EventFormValues {
  const start = utcToZoned(event.startsAt, timeZone);
  const end = event.endsAt ? utcToZoned(event.endsAt, timeZone) : null;
  return {
    type: event.type,
    name: event.name,
    date: start.date,
    startTime: start.time,
    // An end on another day can't be shown in this one-day form; keep it blank-safe.
    endTime: end && end.date === start.date ? end.time : "",
    venueName: event.venueName ?? "",
    address: event.address ?? "",
    dressCode: event.dressCode ?? "",
    theme: event.theme ?? "",
    description: event.description ?? "",
  };
}

/** Picking a type fills in its name, unless the person already typed their own. */
export function withType(values: EventFormValues, type: EventType): EventFormValues {
  const previous = values.type && values.type !== "CUSTOM" ? EVENT_TYPE_LABELS[values.type] : "";
  const untouched = values.name.trim() === "" || values.name === previous;
  return {
    ...values,
    type,
    name: untouched ? (type === "CUSTOM" ? "" : EVENT_TYPE_LABELS[type]) : values.name,
  };
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function validateEventForm(values: EventFormValues): EventFormErrors {
  const errors: EventFormErrors = {};
  const name = values.name.trim();
  if (!name) errors.name = EVENT_NAME_REQUIRED;
  else if (name.length > EVENT_NAME_MAX) errors.name = `Use ${EVENT_NAME_MAX} characters or fewer`;
  if (!isDateOnly(values.date)) errors.date = "Choose the date";
  if (!TIME.test(values.startTime)) errors.startTime = "Choose the start time";
  if (values.endTime && !TIME.test(values.endTime)) errors.endTime = "Choose a valid end time";
  else if (values.endTime && TIME.test(values.startTime) && values.endTime <= values.startTime) {
    errors.endTime = END_AFTER_START;
  }
  for (const key of TEXT_FIELDS) {
    const max = key === "description" ? EVENT_DESCRIPTION_MAX : EVENT_TEXT_MAX;
    if (values[key].trim().length > max) errors[key] = `Use ${max} characters or fewer`;
  }
  return errors;
}

/** Gentle notes from PRD §14 (not errors): the form still saves. */
export function eventWarnings(
  values: EventFormValues,
  weddingDate: string,
): { date?: string; venue?: string } {
  return {
    date:
      isDateOnly(values.date) && values.date > weddingDate
        ? `This date is after your wedding date (${weddingDateLabel(weddingDate)}).`
        : undefined,
    venue: values.venueName.trim() ? undefined : "No venue yet. You can add it later.",
  };
}

function weddingDateLabel(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

function instants(values: EventFormValues, timeZone: string) {
  return {
    startsAt: zonedToUtc(values.date, values.startTime, timeZone).toISOString(),
    endsAt: values.endTime ? zonedToUtc(values.date, values.endTime, timeZone).toISOString() : null,
  };
}

/** POST body: blanks left out. */
export function createPayload(values: EventFormValues, timeZone: string) {
  const { startsAt, endsAt } = instants(values, timeZone);
  return {
    name: values.name.trim(),
    ...(values.type ? { type: values.type } : {}),
    startsAt,
    ...(endsAt ? { endsAt } : {}),
    ...Object.fromEntries(
      TEXT_FIELDS.filter((key) => values[key].trim()).map((key) => [key, values[key].trim()]),
    ),
  };
}

/**
 * PATCH body: only what changed; a cleared field is sent as "" (or null for the end).
 * `original` is the event as stored, so an end hidden from the form (past midnight)
 * moves with the start instead of being left behind.
 */
export function patchPayload(
  initial: EventFormValues,
  values: EventFormValues,
  timeZone: string,
  original?: Pick<EventView, "startsAt" | "endsAt">,
): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  if (values.name.trim() !== initial.name.trim()) patch.name = values.name.trim();
  if (values.type !== initial.type) patch.type = values.type;
  const before = instants(initial, timeZone);
  const after = instants(values, timeZone);
  if (after.startsAt !== before.startsAt) patch.startsAt = after.startsAt;
  // An end on another day isn't shown in the form (blank), so it's only sent if edited...
  if (after.endsAt !== before.endsAt) patch.endsAt = after.endsAt;
  // ...or if the start moved: keep the event's length, so it neither ends before it
  // starts nor stretches across extra days.
  else if (patch.startsAt && !initial.endTime && !values.endTime && original?.endsAt) {
    const length = Date.parse(original.endsAt) - Date.parse(original.startsAt);
    patch.endsAt = new Date(Date.parse(after.startsAt) + length).toISOString();
  }
  for (const key of TEXT_FIELDS) {
    if (values[key].trim() !== initial[key].trim()) patch[key] = values[key].trim();
  }
  return patch;
}

export function isDirty(initial: EventFormValues, values: EventFormValues): boolean {
  return (Object.keys(initial) as EventFormField[]).some(
    (key) => String(initial[key] ?? "").trim() !== String(values[key] ?? "").trim(),
  );
}

/** Server field names → form fields, so API messages land under the right input. */
export function formErrorsFromServer(fields: Record<string, string>): EventFormErrors {
  const errors: EventFormErrors = {};
  for (const [key, message] of Object.entries(fields)) {
    if (key === "startsAt") errors.startTime = message;
    else if (key === "endsAt") errors.endTime = message;
    else if (key in emptyEventForm()) errors[key as EventFormField] = message;
  }
  return errors;
}
