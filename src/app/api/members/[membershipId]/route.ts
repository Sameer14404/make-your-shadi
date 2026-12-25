import { Types } from "mongoose";
import { z } from "zod";

import { changeRoleSchema } from "@/modules/member-invitations/schemas";
import { changeMemberRole, removeMember } from "@/modules/member-invitations/service";
import { requireUser } from "@/server/auth/current-user";
import { objectIdSchema } from "@/server/db/object-id";
import { parseJson, parseParams, route } from "@/server/http/handler";
import { ok } from "@/server/http/responses";

const paramsSchema = z.strictObject({ membershipId: objectIdSchema });

/**
 * DELETE /api/members/:membershipId (API_DESIGN §28): Admin only; never the
 * last Admin; never yourself.
 */
export const DELETE = route<{ params: Promise<{ membershipId: string }> }>(
  async (request, context) => {
    const user = await requireUser(request);
    const { membershipId } = await parseParams(context.params, paramsSchema);
    return ok(await removeMember(user, new Types.ObjectId(membershipId)));
  },
);

/**
 * PATCH /api/members/:membershipId (API_DESIGN §27): Admin only; another
 * member's role only; never leaves the wedding without an Admin.
 */
export const PATCH = route<{ params: Promise<{ membershipId: string }> }>(
  async (request, context) => {
    const user = await requireUser(request);
    const { membershipId } = await parseParams(context.params, paramsSchema);
    const { role } = await parseJson(request, changeRoleSchema);
    return ok(await changeMemberRole(user, new Types.ObjectId(membershipId), role));
  },
);
