import { sendInvitationsSchema } from "@/modules/guest-emails/schemas";
import { processEmailJobs, sendInvitations } from "@/modules/guest-emails/service";
import { requireUser } from "@/server/auth/current-user";
import { afterResponse } from "@/server/http/after-response";
import { parseJson, route } from "@/server/http/handler";
import { created } from "@/server/http/responses";

export const maxDuration = 60;

/**
 * POST /api/guests/actions/send-invitations (API_DESIGN §47): queues one job
 * per guest, then sends the first batch straight away (DECISIONS #38).
 */
export const POST = route(async (request) => {
  const user = await requireUser(request);
  const input = await parseJson(request, sendInvitationsSchema);
  const result = await sendInvitations(user, input);
  if (result.jobsCreated > 0) afterResponse(() => processEmailJobs());
  return created(result);
});
