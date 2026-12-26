import { emailPreviewQuerySchema } from "@/modules/guest-emails/schemas";
import { getEmailPreview } from "@/modules/guest-emails/service";
import { requireUser } from "@/server/auth/current-user";
import { parseQuery, route } from "@/server/http/handler";
import { ok } from "@/server/http/responses";

/** GET /api/guests/email-preview?type= (DECISIONS #38): the email with sample details. */
export const GET = route(async (request) => {
  const user = await requireUser(request);
  const { type } = parseQuery(request, emailPreviewQuerySchema);
  return ok(await getEmailPreview(user, type));
});
