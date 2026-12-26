import { z } from "zod";

/**
 * ObjectId strings (API_DESIGN §95), safe to use in the browser: no Mongoose.
 * Only canonical 24-character hex strings are accepted.
 */
export const OBJECT_ID = /^[a-f\d]{24}$/i;

export function isObjectId(value: unknown): value is string {
  return typeof value === "string" && OBJECT_ID.test(value);
}

/** Zod schema for ObjectId strings in bodies, queries and route params. */
export const objectIdSchema = z.string().regex(OBJECT_ID, "Invalid ID");
