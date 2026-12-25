import { listMembers } from "@/modules/member-invitations/service";
import { requireUser } from "@/server/auth/current-user";
import { route } from "@/server/http/handler";
import { ok } from "@/server/http/responses";

/** GET /api/members (API_DESIGN §21): the caller's wedding members. Admin and Manager. */
export const GET = route(async (request) => {
  const user = await requireUser(request);
  const { members } = await listMembers(user);
  return ok(members);
});
