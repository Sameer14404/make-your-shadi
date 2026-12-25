import { getMe } from "@/modules/auth/service";
import { requireUser } from "@/server/auth/current-user";
import { route } from "@/server/http/handler";
import { ok } from "@/server/http/responses";

/** GET /api/auth/me (API_DESIGN §14): the signed-in user and their wedding, if any. */
export const GET = route(async (request) => {
  const user = await requireUser(request);
  return ok(await getMe(user));
});
