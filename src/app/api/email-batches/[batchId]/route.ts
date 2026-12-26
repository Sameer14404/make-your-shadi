import { batchIdSchema } from "@/modules/guest-emails/schemas";
import { getBatchStatus } from "@/modules/guest-emails/service";
import { requireUser } from "@/server/auth/current-user";
import { parseParams, route } from "@/server/http/handler";
import { ok } from "@/server/http/responses";

/** GET /api/email-batches/:batchId (API_DESIGN §106): progress by status. */
export const GET = route<{ params: Promise<{ batchId: string }> }>(async (request, context) => {
  const user = await requireUser(request);
  const { batchId } = await parseParams(context.params, batchIdSchema);
  return ok(await getBatchStatus(user, batchId));
});
