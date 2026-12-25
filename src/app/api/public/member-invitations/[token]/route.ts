import { z } from "zod";

import { getSessionUser } from "@/modules/auth/service";
import { INVITE_RATE_LIMITS, getPublicInvitation } from "@/modules/member-invitations/service";
import { readSessionToken } from "@/server/auth/cookie";
import { parseParams, route } from "@/server/http/handler";
import { ok } from "@/server/http/responses";
import { clientIp, enforceRateLimits } from "@/server/rate-limit/rate-limiter";

const paramsSchema = z.strictObject({ token: z.string().max(100) });

/**
 * GET /api/public/member-invitations/:token (API_DESIGN §25). No sign-in
 * needed; returns only what the invitation page shows.
 */
export const GET = route<{ params: Promise<{ token: string }> }>(async (request, context) => {
  await enforceRateLimits([[INVITE_RATE_LIMITS.viewPerIp, clientIp(request)]]);
  const { token } = await parseParams(context.params, paramsSchema);
  const view = await getPublicInvitation(token);
  const user = await getSessionUser(readSessionToken(request));
  return ok({ ...view, requiresLogin: user === null });
});
