import { inviteMemberSchema } from "@/modules/member-invitations/schemas";
import { inviteMember, listInvitations } from "@/modules/member-invitations/service";
import { requireUser } from "@/server/auth/current-user";
import { parseJson, route } from "@/server/http/handler";
import { created, ok } from "@/server/http/responses";

/** POST /api/members/invitations (API_DESIGN §22): Admin only; emails the link. */
export const POST = route(async (request) => {
  const user = await requireUser(request);
  const input = await parseJson(request, inviteMemberSchema);
  return created(await inviteMember(user, input));
});

/** GET /api/members/invitations (API_DESIGN §23): pending invitations. Admin only. */
export const GET = route(async (request) => {
  const user = await requireUser(request);
  return ok(await listInvitations(user));
});
