import { createWeddingSchema } from "@/modules/weddings/schemas";
import { createWedding, getCurrentWedding, toWeddingDetails } from "@/modules/weddings/service";
import { requireUser } from "@/server/auth/current-user";
import { AppError } from "@/server/http/app-error";
import { parseJson, route } from "@/server/http/handler";
import { created, ok } from "@/server/http/responses";

/** POST /api/wedding (API_DESIGN §17): create the wedding; the creator becomes ADMIN. */
export const POST = route(async (request) => {
  const user = await requireUser(request);
  const input = await parseJson(request, createWeddingSchema);
  return created(await createWedding(user, input));
});

/** GET /api/wedding (API_DESIGN §18): the signed-in user's wedding, from their membership. */
export const GET = route(async (request) => {
  const user = await requireUser(request);
  const current = await getCurrentWedding(user);
  if (!current) throw new AppError("NOT_FOUND", "You don't have a wedding yet");
  return ok(toWeddingDetails(current.wedding));
});
