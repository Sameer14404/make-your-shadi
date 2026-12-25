import { createWeddingSchema, updateWeddingSchema } from "@/modules/weddings/schemas";
import {
  NO_WEDDING_MESSAGE,
  createWedding,
  getCurrentWedding,
  toWeddingDetails,
  updateWedding,
} from "@/modules/weddings/service";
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
  if (!current) throw new AppError("NOT_FOUND", NO_WEDDING_MESSAGE);
  return ok(toWeddingDetails(current.wedding));
});

/**
 * PATCH /api/wedding (API_DESIGN §18): update the signed-in user's wedding.
 * Admin and Manager allowed; the slug never changes.
 */
export const PATCH = route(async (request) => {
  const user = await requireUser(request);
  const input = await parseJson(request, updateWeddingSchema);
  return ok(await updateWedding(user, input));
});
