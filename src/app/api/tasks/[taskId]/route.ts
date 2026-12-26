import { Types } from "mongoose";
import { z } from "zod";

import { updateTaskSchema } from "@/modules/tasks/schemas";
import { deleteTask, getTask, updateTask } from "@/modules/tasks/service";
import { requireUser } from "@/server/auth/current-user";
import { objectIdSchema } from "@/server/db/object-id";
import { parseJson, parseParams, route } from "@/server/http/handler";
import { ok, success } from "@/server/http/responses";

const paramsSchema = z.strictObject({ taskId: objectIdSchema });
type Context = { params: Promise<{ taskId: string }> };

/** GET /api/tasks/:taskId (API_DESIGN §36). */
export const GET = route<Context>(async (request, context) => {
  const user = await requireUser(request);
  const { taskId } = await parseParams(context.params, paramsSchema);
  return ok(await getTask(user, new Types.ObjectId(taskId)));
});

/** PATCH /api/tasks/:taskId (API_DESIGN §37): partial, with a version check. */
export const PATCH = route<Context>(async (request, context) => {
  const user = await requireUser(request);
  const { taskId } = await parseParams(context.params, paramsSchema);
  const input = await parseJson(request, updateTaskSchema);
  return ok(await updateTask(user, new Types.ObjectId(taskId), input));
});

/** DELETE /api/tasks/:taskId (API_DESIGN §38): really deletes; `{ success: true }`. */
export const DELETE = route<Context>(async (request, context) => {
  const user = await requireUser(request);
  const { taskId } = await parseParams(context.params, paramsSchema);
  await deleteTask(user, new Types.ObjectId(taskId));
  return success();
});
