import { z } from "zod";

import { getEmailSummary } from "@/modules/guest-emails/service";
import { requireUser } from "@/server/auth/current-user";
import { parseQuery, route } from "@/server/http/handler";
import { ok } from "@/server/http/responses";

/** GET /api/guests/email-summary (DECISIONS #38): counts for the strip and send dialogs. */
export const GET = route(async (request) => {
  const user = await requireUser(request);
  parseQuery(request, z.strictObject({}));
  return ok(await getEmailSummary(user));
});
