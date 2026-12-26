import { Types } from "mongoose";
import { z } from "zod";

import { sendReminder } from "@/modules/guest-emails/service";
import { requireUser } from "@/server/auth/current-user";
import { objectIdSchema } from "@/server/db/object-id";
import { parseJson, parseParams, route } from "@/server/http/handler";
import { success } from "@/server/http/responses";

const paramsSchema = z.strictObject({ guestId: objectIdSchema });

/** POST /api/guests/:guestId/send-reminder (API_DESIGN §48): pending guests with an email. */
export const POST = route<{ params: Promise<{ guestId: string }> }>(async (request, context) => {
  const user = await requireUser(request);
  const { guestId } = await parseParams(context.params, paramsSchema);
  await parseJson(request, z.strictObject({}));
  await sendReminder(user, new Types.ObjectId(guestId));
  return success();
});
