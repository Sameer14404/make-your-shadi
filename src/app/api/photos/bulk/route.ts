import { bulkPhotosSchema } from "@/modules/photos/schemas";
import { bulkPhotos } from "@/modules/photos/service";
import { requireUser } from "@/server/auth/current-user";
import { parseJson, route } from "@/server/http/handler";
import { ok } from "@/server/http/responses";

/** POST /api/photos/bulk: delete or move up to 100 selected photos (DECISIONS #37). */
export const POST = route(async (request) => {
  const user = await requireUser(request);
  const input = await parseJson(request, bulkPhotosSchema);
  return ok(await bulkPhotos(user, input));
});
