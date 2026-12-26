import { livestreamSchema } from "@/modules/website/schemas";
import { getLivestream, updateLivestream } from "@/modules/website/service";
import { requireUser } from "@/server/auth/current-user";
import { parseJson, route } from "@/server/http/handler";
import { ok } from "@/server/http/responses";

/** GET /api/wedding/livestream (API_DESIGN §70). */
export const GET = route(async (request) => {
  const user = await requireUser(request);
  return ok(await getLivestream(user));
});

/** PATCH /api/wedding/livestream (API_DESIGN §71); `youtubeUrl: null` removes it (§72). */
export const PATCH = route(async (request) => {
  const user = await requireUser(request);
  const input = await parseJson(request, livestreamSchema);
  return ok(await updateLivestream(user, input));
});

/** DELETE /api/wedding/livestream (API_DESIGN §72). */
export const DELETE = route(async (request) => {
  const user = await requireUser(request);
  return ok(await updateLivestream(user, { youtubeUrl: null }));
});
