import { Types } from "mongoose";

import { isObjectId } from "@/lib/object-id";
import { AppError } from "@/server/http/app-error";

/**
 * ObjectId validation (API_DESIGN §95). Only canonical 24-character hex strings
 * are accepted. `mongoose.isValidObjectId` is deliberately not used: it also
 * accepts arbitrary 12-character strings and numbers. The checks themselves
 * live in `@/lib/object-id` so browser code can share them without Mongoose.
 */
export { isObjectId, objectIdSchema } from "@/lib/object-id";

/** Validates and converts, or throws 400 VALIDATION_ERROR naming the field. */
export function parseObjectId(value: unknown, field = "id"): Types.ObjectId {
  if (!isObjectId(value)) {
    throw new AppError("VALIDATION_ERROR", "Invalid request data", {
      details: { [field]: "Invalid ID" },
    });
  }
  return new Types.ObjectId(value);
}
