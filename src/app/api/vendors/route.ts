import { createVendorSchema, listVendorsQuerySchema } from "@/modules/vendors/schemas";
import { createVendor, listVendors } from "@/modules/vendors/service";
import { requireUser } from "@/server/auth/current-user";
import { parseJson, parseQuery, route } from "@/server/http/handler";
import { created, paginated } from "@/server/http/responses";

/** GET /api/vendors (API_DESIGN §59). */
export const GET = route(async (request) => {
  const user = await requireUser(request);
  const query = parseQuery(request, listVendorsQuerySchema);
  const { data, pagination } = await listVendors(user, query);
  return paginated(data, pagination);
});

/** POST /api/vendors (API_DESIGN §60): a vendor added by hand. */
export const POST = route(async (request) => {
  const user = await requireUser(request);
  const input = await parseJson(request, createVendorSchema);
  return created(await createVendor(user, input));
});
