import { z } from "zod";

import { INVITATION_VIEW_PER_IP, getPublicInvitation } from "@/modules/guests/invitation-service";
import { parseParams, route } from "@/server/http/handler";
import { ok } from "@/server/http/responses";
import { clientIp, enforceRateLimits } from "@/server/rate-limit/rate-limiter";

const paramsSchema = z.strictObject({ token: z.string().max(100) });
const PUBLIC_HEADERS = { "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex" };

/** GET /api/public/invitations/:token (API_DESIGN §50). No sign-in. */
export const GET = route<{ params: Promise<{ token: string }> }>(async (request, context) => {
  await enforceRateLimits([[INVITATION_VIEW_PER_IP, clientIp(request)]]);
  const { token } = await parseParams(context.params, paramsSchema);
  return ok(await getPublicInvitation(token), { headers: PUBLIC_HEADERS });
});
