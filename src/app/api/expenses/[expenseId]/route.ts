import { Types } from "mongoose";
import { z } from "zod";

import { updateExpenseSchema } from "@/modules/expenses/schemas";
import { deleteExpense, getExpense, updateExpense } from "@/modules/expenses/service";
import { requireUser } from "@/server/auth/current-user";
import { objectIdSchema } from "@/server/db/object-id";
import { parseJson, parseParams, route } from "@/server/http/handler";
import { ok, success } from "@/server/http/responses";

const paramsSchema = z.strictObject({ expenseId: objectIdSchema });
type Context = { params: Promise<{ expenseId: string }> };

/** GET /api/expenses/:expenseId (API_DESIGN §56). */
export const GET = route<Context>(async (request, context) => {
  const user = await requireUser(request);
  const { expenseId } = await parseParams(context.params, paramsSchema);
  return ok(await getExpense(user, new Types.ObjectId(expenseId)));
});

/** PATCH /api/expenses/:expenseId (API_DESIGN §57): partial, with a version check. */
export const PATCH = route<Context>(async (request, context) => {
  const user = await requireUser(request);
  const { expenseId } = await parseParams(context.params, paramsSchema);
  const input = await parseJson(request, updateExpenseSchema);
  return ok(await updateExpense(user, new Types.ObjectId(expenseId), input));
});

/** DELETE /api/expenses/:expenseId (API_DESIGN §58): really deletes; `{ success: true }`. */
export const DELETE = route<Context>(async (request, context) => {
  const user = await requireUser(request);
  const { expenseId } = await parseParams(context.params, paramsSchema);
  await deleteExpense(user, new Types.ObjectId(expenseId));
  return success();
});
