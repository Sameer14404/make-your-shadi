import { discoverySearchQuerySchema } from "@/modules/vendors/schemas";
import { searchVendors } from "@/modules/vendors/service";
import { requireUser } from "@/server/auth/current-user";
import { parseQuery, route } from "@/server/http/handler";
import { ok } from "@/server/http/responses";

/** GET /api/vendor-discovery/search (API_DESIGN §65): Google Places, from the server only. */
export const GET = route(async (request) => {
  const user = await requireUser(request);
  const query = parseQuery(request, discoverySearchQuerySchema);
  const { data, ...rest } = await searchVendors(user, query);
  return ok({ results: data, ...rest });
});
