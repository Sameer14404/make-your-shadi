import { signupSchema } from "@/modules/auth/schemas";
import { signup } from "@/modules/auth/service";
import { sessionCookie } from "@/server/auth/cookie";
import { parseJson, route } from "@/server/http/handler";
import { created } from "@/server/http/responses";
import { clientIp } from "@/server/rate-limit/rate-limiter";

/** POST /api/auth/signup (API_DESIGN §11): creates the account and signs it in. */
export const POST = route(async (request) => {
  const input = await parseJson(request, signupSchema);
  const { session, ...data } = await signup(input, { ip: clientIp(request) });
  return created(data, {
    headers: { "Set-Cookie": sessionCookie(session.token, session.expiresAt) },
  });
});
