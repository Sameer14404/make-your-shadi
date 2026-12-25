import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { joinHref } from "@/components/auth/auth-routes";
import { JoinFlow, type JoinScreen } from "@/components/join/join-flow";
import { Spinner } from "@/components/ui/spinner";
import { normalizeEmail } from "@/modules/auth/schemas";
import { lookupInvitation } from "@/modules/member-invitations/service";
import { findMembershipByUserId } from "@/modules/memberships/repository";
import { readServerSession } from "@/server/auth/server-session";
import { Types } from "mongoose";

export const metadata: Metadata = {
  title: "Join wedding",
  robots: { index: false, follow: false },
  // The token is in the URL: never send it to other sites as a referrer.
  referrer: "no-referrer",
};

/** A member invitation link (DECISIONS #27). No sign-in needed to open it. */
export default function JoinPage({ params }: { params: Promise<{ token: string }> }) {
  return (
    <Suspense
      fallback={
        <div
          data-theme="light"
          className="flex min-h-dvh items-center justify-center bg-background"
        >
          <Spinner label="Checking your invitation" />
        </div>
      }
    >
      <Join params={params} />
    </Suspense>
  );
}

async function Join({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  // Expiry depends on the current time: render per request.
  await connection();
  const [lookup, { user }] = await Promise.all([lookupInvitation(token), readServerSession()]);
  return <JoinFlow initial={await firstScreen(lookup, user)} joinPath={joinHref(token)} />;
}

async function firstScreen(
  lookup: Awaited<ReturnType<typeof lookupInvitation>>,
  user: Awaited<ReturnType<typeof readServerSession>>["user"],
): Promise<JoinScreen> {
  if (lookup.state === "invalid") return { screen: "invalid" };
  if (lookup.state === "expired") return { screen: "expired" };
  if (lookup.state === "accepted") return { screen: "used", signedIn: user !== null };

  const { view, invitation } = lookup;
  if (!user) return { screen: "signed-out", view };
  if (normalizeEmail(user.email) !== invitation.emailNormalized) {
    return { screen: "mismatch", view, signedInEmail: user.email };
  }
  const membership = await findMembershipByUserId(new Types.ObjectId(user.id));
  if (membership) {
    return {
      screen: "has-wedding",
      sameWedding: membership.weddingId.equals(invitation.weddingId),
    };
  }
  return { screen: "join", view, signedInEmail: user.email };
}
