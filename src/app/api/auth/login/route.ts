import { loginSchema } from "@/modules/auth/schemas";
import { login } from "@/modules/auth/service";
import { readSessionToken, sessionCookie } from "@/server/auth/cookie";
import { parseJson, route } from "@/server/http/handler";
import { ok } from "@/server/http/responses";
import { clientIp } from "@/server/rate-limit/rate-limiter";

/** POST /api/auth/login (API_DESIGN §12). Wrong email and wrong password look the same. */
export const POST = route(async (request) => {
  const input = await parseJson(request, loginSchema);
  const { session, ...data } = await login(input, {
    ip: clientIp(request),
    previousSessionToken: readSessionToken(request),
  });
  return ok(data, {
    headers: { "Set-Cookie": sessionCookie(session.token, session.expiresAt) },
  });
});
