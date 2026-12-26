import { confirmUploadSchema, listPhotosQuerySchema } from "@/modules/photos/schemas";
import { confirmUpload, listPhotos } from "@/modules/photos/service";
import { requireUser } from "@/server/auth/current-user";
import { parseJson, parseQuery, route } from "@/server/http/handler";
import { created, cursorPage } from "@/server/http/responses";

/** GET /api/photos (API_DESIGN §75): newest first, by album and uploader, cursor pages. */
export const GET = route(async (request) => {
  const user = await requireUser(request);
  const query = parseQuery(request, listPhotosQuerySchema);
  const { data, nextCursor } = await listPhotos(user, query);
  return cursorPage(data, nextCursor);
});

/** POST /api/photos (API_DESIGN §77): confirms a finished upload. */
export const POST = route(async (request) => {
  const user = await requireUser(request);
  const input = await parseJson(request, confirmUploadSchema);
  return created(await confirmUpload(user, input));
});
