import { uploadRequestSchema } from "@/modules/photos/schemas";
import { requestGuestUpload } from "@/modules/photos/service";
import { parseJson, parseParams, route } from "@/server/http/handler";
import { ok } from "@/server/http/responses";
import { clientIp } from "@/server/rate-limit/rate-limiter";

import { GALLERY_HEADERS, galleryParamsSchema, type GalleryContext } from "../../shared";

/** POST /api/public/galleries/:token/upload-url (API_DESIGN §81): no sign-in, rate limited. */
export const POST = route<GalleryContext>(async (request, context) => {
  const { token } = await parseParams(context.params, galleryParamsSchema);
  const input = await parseJson(request, uploadRequestSchema);
  return ok(await requestGuestUpload(token, input, clientIp(request)), {
    headers: GALLERY_HEADERS,
  });
});
