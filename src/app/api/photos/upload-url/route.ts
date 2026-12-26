import { uploadRequestSchema } from "@/modules/photos/schemas";
import { requestUpload } from "@/modules/photos/service";
import { requireUser } from "@/server/auth/current-user";
import { parseJson, route } from "@/server/http/handler";
import { ok } from "@/server/http/responses";

/** POST /api/photos/upload-url (API_DESIGN §76): a signed, one-off upload. */
export const POST = route(async (request) => {
  const user = await requireUser(request);
  const input = await parseJson(request, uploadRequestSchema);
  return ok(await requestUpload(user, input));
});
