import { Types } from "mongoose";
import { z } from "zod";

import { updateEventSchema } from "@/modules/events/schemas";
import { archiveEvent, getEvent, updateEvent } from "@/modules/events/service";
import { requireUser } from "@/server/auth/current-user";
import { objectIdSchema } from "@/server/db/object-id";
import { parseJson, parseParams, route } from "@/server/http/handler";
import { ok } from "@/server/http/responses";

const paramsSchema = z.strictObject({ eventId: objectIdSchema });
type Context = { params: Promise<{ eventId: string }> };

/** GET /api/events/:eventId (API_DESIGN §31). */
export const GET = route<Context>(async (request, context) => {
  const user = await requireUser(request);
  const { eventId } = await parseParams(context.params, paramsSchema);
  return ok(await getEvent(user, new Types.ObjectId(eventId)));
});

/** PATCH /api/events/:eventId (API_DESIGN §32): partial; archived events are read-only. */
export const PATCH = route<Context>(async (request, context) => {
  const user = await requireUser(request);
  const { eventId } = await parseParams(context.params, paramsSchema);
  const input = await parseJson(request, updateEventSchema);
  return ok(await updateEvent(user, new Types.ObjectId(eventId), input));
});

/** DELETE /api/events/:eventId (API_DESIGN §33): archives, never deletes. */
export const DELETE = route<Context>(async (request, context) => {
  const user = await requireUser(request);
  const { eventId } = await parseParams(context.params, paramsSchema);
  return ok(await archiveEvent(user, new Types.ObjectId(eventId)));
});
