import { getPublicGallery } from "@/modules/photos/service";
import { parseParams, route } from "@/server/http/handler";
import { ok } from "@/server/http/responses";
import { clientIp } from "@/server/rate-limit/rate-limiter";

import { GALLERY_HEADERS, galleryParamsSchema, type GalleryContext } from "../shared";

/** GET /api/public/galleries/:token (API_DESIGN §80). No sign-in. */
export const GET = route<GalleryContext>(async (request, context) => {
  const { token } = await parseParams(context.params, galleryParamsSchema);
  return ok(await getPublicGallery(token, clientIp(request)), { headers: GALLERY_HEADERS });
});
