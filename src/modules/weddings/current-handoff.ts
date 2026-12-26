import "server-only";

import type { MembershipDocument } from "@/modules/memberships/model";
import type { PublicUser } from "@/modules/auth/schemas";

import type { WeddingDocument } from "./model";

export type MembershipWithWedding = {
  membership: MembershipDocument;
  wedding: WeddingDocument;
} | null;

/**
 * The session lookup already joins the user's membership and wedding. It
 * leaves that result here, keyed by the very user object it returned, so the
 * first getCurrentWedding() of the same request needs no extra round trip.
 * Taken once: any later call (e.g. after a change in the same request) reads
 * the database again. Keyed weakly, so nothing outlives the request.
 */
const handoff = new WeakMap<PublicUser, MembershipWithWedding>();

export function leaveCurrentWedding(user: PublicUser, found: MembershipWithWedding): void {
  handoff.set(user, found);
}

export function takeCurrentWedding(user: PublicUser): MembershipWithWedding | undefined {
  if (!handoff.has(user)) return undefined;
  const found = handoff.get(user)!;
  handoff.delete(user);
  return found;
}
