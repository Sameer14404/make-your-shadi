import { z } from "zod";

import { revokeMemberInvitation } from "@/modules/member-invitations/service";
import { requireUser } from "@/server/auth/current-user";
import { objectIdSchema } from "@/server/db/object-id";
import { parseParams, route } from "@/server/http/handler";
import { ok } from "@/server/http/responses";
import { Types } from "mongoose";

const paramsSchema = z.strictObject({ invitationId: objectIdSchema });

/** DELETE /api/members/invitations/:invitationId (API_DESIGN §24): marks it REVOKED. Admin only. */
export const DELETE = route<{ params: Promise<{ invitationId: string }> }>(
  async (request, context) => {
    const user = await requireUser(request);
    const { invitationId } = await parseParams(context.params, paramsSchema);
    return ok(await revokeMemberInvitation(user, new Types.ObjectId(invitationId)));
  },
);
