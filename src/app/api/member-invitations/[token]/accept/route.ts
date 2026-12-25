import { z } from "zod";

import { acceptInvitation } from "@/modules/member-invitations/service";
import { requireUser } from "@/server/auth/current-user";
import { parseParams, route } from "@/server/http/handler";
import { ok } from "@/server/http/responses";

const paramsSchema = z.strictObject({ token: z.string().max(100) });

/**
 * POST /api/member-invitations/:token/accept (API_DESIGN §26): joins the
 * signed-in user to the wedding, if the invitation is for their email.
 */
export const POST = route<{ params: Promise<{ token: string }> }>(async (request, context) => {
  const user = await requireUser(request);
  const { token } = await parseParams(context.params, paramsSchema);
  return ok(await acceptInvitation(user, token));
});
