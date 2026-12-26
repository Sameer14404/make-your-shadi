import "server-only";

import { after } from "next/server";

import { logger } from "@/server/logging/logger";

/**
 * Runs work after the response is sent (Next `after`). Best effort: email
 * jobs it starts stay in MongoDB, so the scheduled worker finishes anything
 * this doesn't (DECISIONS #38).
 */
export function afterResponse(work: () => Promise<unknown>): void {
  after(async () => {
    try {
      await work();
    } catch (error) {
      logger.error("after_response.failed", { error });
    }
  });
}
