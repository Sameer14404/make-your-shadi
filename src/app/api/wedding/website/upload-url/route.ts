import { websiteUploadRequestSchema } from "@/modules/website/schemas";
import { requestWebsiteUpload } from "@/modules/website/service";
import { requireUser } from "@/server/auth/current-user";
import { parseJson, route } from "@/server/http/handler";
import { ok } from "@/server/http/responses";

/** POST /api/wedding/website/upload-url: a signed, one-off upload of a cover or website photo. */
export const POST = route(async (request) => {
  const user = await requireUser(request);
  const input = await parseJson(request, websiteUploadRequestSchema);
  return ok(await requestWebsiteUpload(user, input));
});
