import { sendRemindersSchema } from "@/modules/guest-emails/schemas";
import { processEmailJobs, sendReminders } from "@/modules/guest-emails/service";
import { requireUser } from "@/server/auth/current-user";
import { afterResponse } from "@/server/http/after-response";
import { parseJson, route } from "@/server/http/handler";
import { created } from "@/server/http/responses";

export const maxDuration = 60;

/** POST /api/guests/actions/send-reminders (API_DESIGN §49): pending guests, skipping recent reminders. */
export const POST = route(async (request) => {
  const user = await requireUser(request);
  const input = await parseJson(request, sendRemindersSchema);
  const result = await sendReminders(user, input);
  if (result.jobsCreated > 0) afterResponse(() => processEmailJobs());
  return created(result);
});
