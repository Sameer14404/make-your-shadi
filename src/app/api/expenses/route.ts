import { createExpenseSchema, listExpensesQuerySchema } from "@/modules/expenses/schemas";
import { createExpense, listExpenses } from "@/modules/expenses/service";
import { requireUser } from "@/server/auth/current-user";
import { parseJson, parseQuery, route } from "@/server/http/handler";
import { created, paginated } from "@/server/http/responses";

/** GET /api/expenses (API_DESIGN §53): filtered, newest expense date first. */
export const GET = route(async (request) => {
  const user = await requireUser(request);
  const query = parseQuery(request, listExpensesQuerySchema);
  const { data, pagination } = await listExpenses(user, query);
  return paginated(data, pagination);
});

/** POST /api/expenses (API_DESIGN §54): Admins and Managers. */
export const POST = route(async (request) => {
  const user = await requireUser(request);
  const input = await parseJson(request, createExpenseSchema);
  return created(await createExpense(user, input));
});
