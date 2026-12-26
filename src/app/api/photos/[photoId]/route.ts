import { z } from "zod";

import { objectIdSchema } from "@/lib/object-id";
import { deletePhoto } from "@/modules/photos/service";
import { requireUser } from "@/server/auth/current-user";
import { parseParams, route } from "@/server/http/handler";
import { success } from "@/server/http/responses";

const paramsSchema = z.strictObject({ photoId: objectIdSchema });

/** DELETE /api/photos/:photoId (API_DESIGN §78): removes the image, then the record. */
export const DELETE = route<{ params: Promise<{ photoId: string }> }>(async (request, context) => {
  const user = await requireUser(request);
  const { photoId } = await parseParams(context.params, paramsSchema);
  await deletePhoto(user, photoId);
  return success();
});
