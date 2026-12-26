import { createTaskSchema, listTasksQuerySchema } from "@/modules/tasks/schemas";
import { createTask, listTasks } from "@/modules/tasks/service";
import { requireUser } from "@/server/auth/current-user";
import { parseJson, parseQuery, route } from "@/server/http/handler";
import { created, paginated } from "@/server/http/responses";

/** GET /api/tasks (API_DESIGN §34): filtered, open tasks first by due date. */
export const GET = route(async (request) => {
  const user = await requireUser(request);
  const query = parseQuery(request, listTasksQuerySchema);
  const { data, pagination } = await listTasks(user, query);
  return paginated(data, pagination);
});

/** POST /api/tasks (API_DESIGN §35): Admins and Managers. */
export const POST = route(async (request) => {
  const user = await requireUser(request);
  const input = await parseJson(request, createTaskSchema);
  return created(await createTask(user, input));
});
