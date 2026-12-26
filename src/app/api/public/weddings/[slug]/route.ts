import { z } from "zod";

import { websiteSlugSchema } from "@/modules/website/schemas";
import { WEBSITE_VIEW_PER_IP, getPublicWebsite } from "@/modules/website/service";
import { parseParams, route } from "@/server/http/handler";
import { ok } from "@/server/http/responses";
import { clientIp, enforceRateLimits } from "@/server/rate-limit/rate-limiter";

const paramsSchema = z.strictObject({ slug: websiteSlugSchema });
/** Shared by link only: search engines are asked not to list it (DECISIONS #42). */
const PUBLIC_HEADERS = { "X-Robots-Tag": "noindex" };

/** GET /api/public/weddings/:slug (API_DESIGN §69). No sign-in; unpublished is 404. */
export const GET = route<{ params: Promise<{ slug: string }> }>(async (request, context) => {
  await enforceRateLimits([[WEBSITE_VIEW_PER_IP, clientIp(request)]]);
  const { slug } = await parseParams(context.params, paramsSchema);
  return ok(await getPublicWebsite(slug), { headers: PUBLIC_HEADERS });
});
