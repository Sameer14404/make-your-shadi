import { expenseSummaryQuerySchema } from "@/modules/expenses/schemas";
import { getExpenseSummary } from "@/modules/expenses/service";
import { requireUser } from "@/server/auth/current-user";
import { parseQuery, route } from "@/server/http/handler";
import { ok } from "@/server/http/responses";

/** GET /api/expenses/summary (API_DESIGN §55): total and by category, optionally filtered. */
export const GET = route(async (request) => {
  const user = await requireUser(request);
  const query = parseQuery(request, expenseSummaryQuerySchema);
  return ok(await getExpenseSummary(user, query));
});
