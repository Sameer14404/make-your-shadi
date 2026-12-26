import { getAlbums } from "@/modules/photos/service";
import { requireUser } from "@/server/auth/current-user";
import { route } from "@/server/http/handler";
import { ok } from "@/server/http/responses";

/** GET /api/photos/albums: photo counts per event album (DECISIONS #37). */
export const GET = route(async (request) => {
  const user = await requireUser(request);
  return ok(await getAlbums(user));
});
