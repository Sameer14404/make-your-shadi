import { confirmUploadSchema } from "@/modules/photos/schemas";
import { confirmWebsiteUpload } from "@/modules/website/service";
import { requireUser } from "@/server/auth/current-user";
import { parseJson, route } from "@/server/http/handler";
import { created } from "@/server/http/responses";

/** POST /api/wedding/website/images: confirms a finished upload; returns the settings. */
export const POST = route(async (request) => {
  const user = await requireUser(request);
  const input = await parseJson(request, confirmUploadSchema);
  return created(await confirmWebsiteUpload(user, input));
});
