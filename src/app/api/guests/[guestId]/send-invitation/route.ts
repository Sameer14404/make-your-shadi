import { Types } from "mongoose";
import { z } from "zod";

import { sendOneInvitationSchema } from "@/modules/guest-emails/schemas";
import { sendInvitation } from "@/modules/guest-emails/service";
import { requireUser } from "@/server/auth/current-user";
import { objectIdSchema } from "@/server/db/object-id";
import { parseJson, parseParams, route } from "@/server/http/handler";
import { success } from "@/server/http/responses";

const paramsSchema = z.strictObject({ guestId: objectIdSchema });

/** POST /api/guests/:guestId/send-invitation (API_DESIGN §46): sends now; resending allowed. */
export const POST = route<{ params: Promise<{ guestId: string }> }>(async (request, context) => {
  const user = await requireUser(request);
  const { guestId } = await parseParams(context.params, paramsSchema);
  const { note } = await parseJson(request, sendOneInvitationSchema);
  await sendInvitation(user, new Types.ObjectId(guestId), note);
  return success();
});
