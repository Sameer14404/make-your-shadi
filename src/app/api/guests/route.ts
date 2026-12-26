import { createGuestSchema, listGuestsQuerySchema } from "@/modules/guests/schemas";
import { createGuest, listGuests } from "@/modules/guests/service";
import { requireUser } from "@/server/auth/current-user";
import { parseJson, parseQuery, route } from "@/server/http/handler";
import { created, paginated } from "@/server/http/responses";

/** GET /api/guests (API_DESIGN §39): searched, filtered, paged by name. */
export const GET = route(async (request) => {
  const user = await requireUser(request);
  const query = parseQuery(request, listGuestsQuerySchema);
  const { data, pagination } = await listGuests(user, query);
  return paginated(data, pagination);
});

/** POST /api/guests (API_DESIGN §40): Admins and Managers. */
export const POST = route(async (request) => {
  const user = await requireUser(request);
  const input = await parseJson(request, createGuestSchema);
  return created(await createGuest(user, input));
});
