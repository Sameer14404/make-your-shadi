import { getDashboard } from "@/modules/dashboard/service";
import { requireUser } from "@/server/auth/current-user";
import { route } from "@/server/http/handler";
import { ok } from "@/server/http/responses";

/**
 * GET /api/dashboard (API_DESIGN §20): the signed-in user's own wedding only.
 * Parts not built yet come back as labelled samples (`data.sample`).
 */
export const GET = route(async (request) => {
  const user = await requireUser(request);
  return ok(await getDashboard(user));
});
