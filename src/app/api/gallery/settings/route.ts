import { gallerySettingsSchema } from "@/modules/photos/schemas";
import { getGallerySettings, updateGallerySettings } from "@/modules/photos/service";
import { requireUser } from "@/server/auth/current-user";
import { parseJson, route } from "@/server/http/handler";
import { ok } from "@/server/http/responses";

/** GET /api/gallery/settings (API_DESIGN §73). */
export const GET = route(async (request) => {
  const user = await requireUser(request);
  return ok(await getGallerySettings(user));
});

/** PATCH /api/gallery/settings (API_DESIGN §74): Admins and Managers. */
export const PATCH = route(async (request) => {
  const user = await requireUser(request);
  const input = await parseJson(request, gallerySettingsSchema);
  return ok(await updateGallerySettings(user, input));
});
