import { vendorFromPlaceSchema } from "@/modules/vendors/schemas";
import { createVendorFromPlace } from "@/modules/vendors/service";
import { requireUser } from "@/server/auth/current-user";
import { parseJson, route } from "@/server/http/handler";
import { created } from "@/server/http/responses";

/** POST /api/vendors/from-place (API_DESIGN §61): the server fetches the place itself. */
export const POST = route(async (request) => {
  const user = await requireUser(request);
  const input = await parseJson(request, vendorFromPlaceSchema);
  return created(await createVendorFromPlace(user, input));
});
