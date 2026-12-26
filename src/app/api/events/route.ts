import { createEventSchema, listEventsQuerySchema } from "@/modules/events/schemas";
import { createEvent, listEvents } from "@/modules/events/service";
import { requireUser } from "@/server/auth/current-user";
import { parseJson, parseQuery, route } from "@/server/http/handler";
import { created, ok } from "@/server/http/responses";

/** GET /api/events (API_DESIGN §29): the user's wedding, `startsAt` ascending. */
export const GET = route(async (request) => {
  const user = await requireUser(request);
  const query = parseQuery(request, listEventsQuerySchema);
  return ok(await listEvents(user, query));
});

/** POST /api/events (API_DESIGN §30): Admins and Managers. */
export const POST = route(async (request) => {
  const user = await requireUser(request);
  const input = await parseJson(request, createEventSchema);
  return created(await createEvent(user, input));
});
