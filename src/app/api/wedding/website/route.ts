import { updateWebsiteSchema } from "@/modules/website/schemas";
import { getWebsiteSettings, updateWebsite } from "@/modules/website/service";
import { requireUser } from "@/server/auth/current-user";
import { parseJson, route } from "@/server/http/handler";
import { ok } from "@/server/http/responses";

/** GET /api/wedding/website (API_DESIGN §67): the website settings of the caller's wedding. */
export const GET = route(async (request) => {
  const user = await requireUser(request);
  return ok(await getWebsiteSettings(user));
});

/** PATCH /api/wedding/website (API_DESIGN §68, DECISIONS #42). Admin or Manager. */
export const PATCH = route(async (request) => {
  const user = await requireUser(request);
  const input = await parseJson(request, updateWebsiteSchema);
  return ok(await updateWebsite(user, input));
});
