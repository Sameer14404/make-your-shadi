import { Types } from "mongoose";
import { z } from "zod";

import { getRsvpSummary } from "@/modules/guests/service";
import { requireUser } from "@/server/auth/current-user";
import { objectIdSchema } from "@/server/db/object-id";
import { parseQuery, route } from "@/server/http/handler";
import { ok } from "@/server/http/responses";

const querySchema = z.strictObject({ eventId: objectIdSchema.optional() });

/** GET /api/guests/rsvp-summary (API_DESIGN §52): invitations vs. people. */
export const GET = route(async (request) => {
  const user = await requireUser(request);
  const { eventId } = parseQuery(request, querySchema);
  return ok(await getRsvpSummary(user, eventId ? new Types.ObjectId(eventId) : undefined));
});
