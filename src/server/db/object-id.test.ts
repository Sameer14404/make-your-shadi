import { Types } from "mongoose";
import { describe, expect, it } from "vitest";

import { AppError } from "@/server/http/app-error";

import { isObjectId, objectIdSchema, parseObjectId } from "./object-id";

const VALID = "65abc1234567890abcdef123";

describe("ObjectId validation (API_DESIGN §95)", () => {
  it("accepts canonical 24-character hex strings", () => {
    expect(isObjectId(VALID)).toBe(true);
    expect(isObjectId(VALID.toUpperCase())).toBe(true);
    expect(objectIdSchema.safeParse(VALID).success).toBe(true);
  });

  it.each([
    ["12-character string accepted by mongoose", "abcdefghijkl"],
    ["too short", "65abc123"],
    ["too long", `${VALID}0`],
    ["non-hex", "65abc1234567890abcdefxyz"],
    ["empty", ""],
    ["whitespace padded", ` ${VALID}`],
    ["operator injection", '{"$ne":null}'],
  ])("rejects %s", (_label, value) => {
    expect(isObjectId(value)).toBe(false);
    expect(objectIdSchema.safeParse(value).success).toBe(false);
  });

  it("rejects non-strings", () => {
    for (const value of [undefined, null, 123, {}, { $ne: null }, new Types.ObjectId()]) {
      expect(isObjectId(value)).toBe(false);
    }
  });

  it("parseObjectId returns an ObjectId", () => {
    const id = parseObjectId(VALID, "eventId");
    expect(id).toBeInstanceOf(Types.ObjectId);
    expect(id.toHexString()).toBe(VALID);
  });

  it("parseObjectId throws VALIDATION_ERROR naming the field", () => {
    try {
      parseObjectId("nope", "eventId");
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).code).toBe("VALIDATION_ERROR");
      expect((error as AppError).details).toEqual({ eventId: "Invalid ID" });
    }
  });
});
