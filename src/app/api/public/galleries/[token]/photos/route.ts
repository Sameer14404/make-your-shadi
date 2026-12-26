import { confirmUploadSchema, publicPhotosQuerySchema } from "@/modules/photos/schemas";
import { confirmGuestUpload, listPublicPhotos } from "@/modules/photos/service";
import { parseJson, parseParams, parseQuery, route } from "@/server/http/handler";
import { created, cursorPage } from "@/server/http/responses";
import { clientIp } from "@/server/rate-limit/rate-limiter";

import { GALLERY_HEADERS, galleryParamsSchema, type GalleryContext } from "../../shared";

/** GET /api/public/galleries/:token/photos (API_DESIGN §79): gallery-safe photos. */
export const GET = route<GalleryContext>(async (request, context) => {
  const { token } = await parseParams(context.params, galleryParamsSchema);
  const query = parseQuery(request, publicPhotosQuerySchema);
  const { data, nextCursor } = await listPublicPhotos(token, query, clientIp(request));
  return cursorPage(data, nextCursor, { headers: GALLERY_HEADERS });
});

/** POST /api/public/galleries/:token/photos (API_DESIGN §82): confirms a guest upload. */
export const POST = route<GalleryContext>(async (request, context) => {
  const { token } = await parseParams(context.params, galleryParamsSchema);
  const input = await parseJson(request, confirmUploadSchema);
  return created(await confirmGuestUpload(token, input, clientIp(request)), {
    headers: GALLERY_HEADERS,
  });
});
