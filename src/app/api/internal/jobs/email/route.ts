import { timingSafeEqual } from "node:crypto";

import { getServerEnv } from "@/config/env";
import { processEmailJobs } from "@/modules/guest-emails/service";
import { AppError } from "@/server/http/app-error";
import { route } from "@/server/http/handler";
import { ok } from "@/server/http/responses";

export const maxDuration = 60;

/** Constant-time check of `Authorization: Bearer <CRON_SECRET>`. */
function assertCron(request: Request): void {
  const secret = getServerEnv().CRON_SECRET;
  const given = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret ?? ""}`;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  if (!secret || a.length !== b.length || !timingSafeEqual(a, b)) {
    throw new AppError("UNAUTHENTICATED", "Unauthorized");
  }
}

/**
 * The email worker (SYSTEM_DESIGN §49, DECISIONS #38): up to 50 emails per
 * run. Called every 10 minutes by GitHub Actions (POST) and once a day by
 * Vercel Cron (GET), both with the CRON_SECRET bearer token.
 */
const run = route(
  async (request) => {
    assertCron(request);
    return ok(await processEmailJobs());
  },
  { allowCrossOrigin: true },
);

export const GET = run;
export const POST = run;
