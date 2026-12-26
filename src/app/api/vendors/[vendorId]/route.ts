import { Types } from "mongoose";
import { z } from "zod";

import { updateVendorSchema } from "@/modules/vendors/schemas";
import { archiveVendor, getVendor, updateVendor } from "@/modules/vendors/service";
import { requireUser } from "@/server/auth/current-user";
import { objectIdSchema } from "@/server/db/object-id";
import { parseJson, parseParams, route } from "@/server/http/handler";
import { ok, success } from "@/server/http/responses";

const paramsSchema = z.strictObject({ vendorId: objectIdSchema });
type Context = { params: Promise<{ vendorId: string }> };

/** GET /api/vendors/:vendorId (API_DESIGN §62). */
export const GET = route<Context>(async (request, context) => {
  const user = await requireUser(request);
  const { vendorId } = await parseParams(context.params, paramsSchema);
  return ok(await getVendor(user, new Types.ObjectId(vendorId)));
});

/** PATCH /api/vendors/:vendorId (API_DESIGN §63): partial, with a version check. */
export const PATCH = route<Context>(async (request, context) => {
  const user = await requireUser(request);
  const { vendorId } = await parseParams(context.params, paramsSchema);
  const input = await parseJson(request, updateVendorSchema);
  return ok(await updateVendor(user, new Types.ObjectId(vendorId), input));
});

/** DELETE /api/vendors/:vendorId (API_DESIGN §64): archives, never deletes. */
export const DELETE = route<Context>(async (request, context) => {
  const user = await requireUser(request);
  const { vendorId } = await parseParams(context.params, paramsSchema);
  await archiveVendor(user, new Types.ObjectId(vendorId));
  return success();
});
