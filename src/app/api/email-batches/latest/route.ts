import { getLatestBatch } from "@/modules/guest-emails/service";
import { requireUser } from "@/server/auth/current-user";
import { route } from "@/server/http/handler";
import { ok } from "@/server/http/responses";

/** GET /api/email-batches/latest (DECISIONS #38): the newest batch from the last 7 days, or null. */
export const GET = route(async (request) => {
  const user = await requireUser(request);
  return ok(await getLatestBatch(user));
});
