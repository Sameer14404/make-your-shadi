import { websitePhotoParamsSchema } from "@/modules/website/schemas";
import { deleteWebsitePhoto } from "@/modules/website/service";
import { requireUser } from "@/server/auth/current-user";
import { parseParams, route } from "@/server/http/handler";
import { ok } from "@/server/http/responses";

/** DELETE /api/wedding/website/photos/:photoId: removes a website photo; returns the settings. */
export const DELETE = route<{ params: Promise<{ photoId: string }> }>(async (request, context) => {
  const user = await requireUser(request);
  const { photoId } = await parseParams(context.params, websitePhotoParamsSchema);
  return ok(await deleteWebsitePhoto(user, photoId));
});
