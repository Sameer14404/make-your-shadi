import { logout } from "@/modules/auth/service";
import { clearedSessionCookie, readSessionToken } from "@/server/auth/cookie";
import { defaultMessageFor } from "@/server/http/app-error";
import { route } from "@/server/http/handler";
import { errorResponse, success } from "@/server/http/responses";

/**
 * POST /api/auth/logout (API_DESIGN §13). Deletes the session and clears the
 * cookie. Without a valid session it returns 401, but still clears the cookie
 * so the browser never keeps a dead token.
 */
export const POST = route(async (request) => {
  const deleted = await logout(readSessionToken(request));
  const headers = { "Set-Cookie": clearedSessionCookie() };
  if (!deleted) {
    return errorResponse(401, "UNAUTHENTICATED", defaultMessageFor("UNAUTHENTICATED"), undefined, {
      headers,
    });
  }
  return success({ headers });
});
