import { z } from "zod";

import { submitRsvp } from "@/modules/guests/invitation-service";
import { rsvpSchema } from "@/modules/guests/schemas";
import { parseJson, parseParams, route } from "@/server/http/handler";
import { ok } from "@/server/http/responses";
import { clientIp } from "@/server/rate-limit/rate-limiter";

const paramsSchema = z.strictObject({ token: z.string().max(100) });

/**
 * POST /api/public/invitations/:token/rsvp (API_DESIGN §51). No sign-in;
 * same-origin only (route()). One reply covers every invited event.
 */
export const POST = route<{ params: Promise<{ token: string }> }>(async (request, context) => {
  const { token } = await parseParams(context.params, paramsSchema);
  const input = await parseJson(request, rsvpSchema);
  return ok(await submitRsvp(token, input, clientIp(request)), {
    headers: { "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex" },
  });
});
