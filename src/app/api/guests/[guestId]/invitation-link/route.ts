import { Types } from "mongoose";
import { z } from "zod";

import { getInvitationLink } from "@/modules/guests/service";
import { requireUser } from "@/server/auth/current-user";
import { objectIdSchema } from "@/server/db/object-id";
import { parseParams, route } from "@/server/http/handler";
import { ok } from "@/server/http/responses";

const paramsSchema = z.strictObject({ guestId: objectIdSchema });

/** GET /api/guests/:guestId/invitation-link (API_DESIGN §45): the stable share URL. */
export const GET = route<{ params: Promise<{ guestId: string }> }>(async (request, context) => {
  const user = await requireUser(request);
  const { guestId } = await parseParams(context.params, paramsSchema);
  return ok(await getInvitationLink(user, new Types.ObjectId(guestId)));
});
