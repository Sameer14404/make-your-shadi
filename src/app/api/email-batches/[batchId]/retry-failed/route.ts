import { z } from "zod";

import { batchIdSchema } from "@/modules/guest-emails/schemas";
import { processEmailJobs, retryFailed } from "@/modules/guest-emails/service";
import { requireUser } from "@/server/auth/current-user";
import { afterResponse } from "@/server/http/after-response";
import { parseJson, parseParams, route } from "@/server/http/handler";
import { ok } from "@/server/http/responses";

export const maxDuration = 60;

/** POST /api/email-batches/:batchId/retry-failed (API_DESIGN §106). */
export const POST = route<{ params: Promise<{ batchId: string }> }>(async (request, context) => {
  const user = await requireUser(request);
  const { batchId } = await parseParams(context.params, batchIdSchema);
  await parseJson(request, z.strictObject({}));
  const result = await retryFailed(user, batchId);
  if (result.retried > 0) afterResponse(() => processEmailJobs());
  return ok(result);
});
