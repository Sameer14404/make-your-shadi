import { Types } from "mongoose";
import { z } from "zod";

import { updateGuestSchema } from "@/modules/guests/schemas";
import { deleteGuest, getGuest, updateGuest } from "@/modules/guests/service";
import { requireUser } from "@/server/auth/current-user";
import { objectIdSchema } from "@/server/db/object-id";
import { parseJson, parseParams, route } from "@/server/http/handler";
import { ok, success } from "@/server/http/responses";

const paramsSchema = z.strictObject({ guestId: objectIdSchema });
type Context = { params: Promise<{ guestId: string }> };

/** GET /api/guests/:guestId (API_DESIGN §41). */
export const GET = route<Context>(async (request, context) => {
  const user = await requireUser(request);
  const { guestId } = await parseParams(context.params, paramsSchema);
  return ok(await getGuest(user, new Types.ObjectId(guestId)));
});

/** PATCH /api/guests/:guestId (API_DESIGN §42): partial, with a version check. */
export const PATCH = route<Context>(async (request, context) => {
  const user = await requireUser(request);
  const { guestId } = await parseParams(context.params, paramsSchema);
  const input = await parseJson(request, updateGuestSchema);
  return ok(await updateGuest(user, new Types.ObjectId(guestId), input));
});

/** DELETE /api/guests/:guestId (API_DESIGN §43): really deletes; `{ success: true }`. */
export const DELETE = route<Context>(async (request, context) => {
  const user = await requireUser(request);
  const { guestId } = await parseParams(context.params, paramsSchema);
  await deleteGuest(user, new Types.ObjectId(guestId));
  return success();
});
