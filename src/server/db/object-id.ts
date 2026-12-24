import { Types } from "mongoose";
import { z } from "zod";

import { AppError } from "@/server/http/app-error";

/**
 * ObjectId validation (API_DESIGN §95). Only canonical 24-character hex strings
 * are accepted. `mongoose.isValidObjectId` is deliberately not used: it also
 * accepts arbitrary 12-character strings and numbers.
 */
const OBJECT_ID = /^[a-f\d]{24}$/i;

export function isObjectId(value: unknown): value is string {
  return typeof value === "string" && OBJECT_ID.test(value);
}

/** Zod schema for ObjectId strings in bodies, queries and route params. */
export const objectIdSchema = z.string().regex(OBJECT_ID, "Invalid ID");

/** Validates and converts, or throws 400 VALIDATION_ERROR naming the field. */
export function parseObjectId(value: unknown, field = "id"): Types.ObjectId {
  if (!isObjectId(value)) {
    throw new AppError("VALIDATION_ERROR", "Invalid request data", {
      details: { [field]: "Invalid ID" },
    });
  }
  return new Types.ObjectId(value);
}
