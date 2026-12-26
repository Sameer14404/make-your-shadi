import type { Metadata } from "next";
import { headers } from "next/headers";
import { connection } from "next/server";
import { Suspense } from "react";

import { IconFont } from "@/components/icons";
import { InvitationUnavailable, InvitationView } from "@/components/invite/invitation-view";
import { Spinner } from "@/components/ui/spinner";
import { INVITATION_VIEW_PER_IP, getPublicInvitation } from "@/modules/guests/invitation-service";
import { consumeRateLimit } from "@/server/rate-limit/rate-limiter";
import { AppError } from "@/server/http/app-error";

export const metadata: Metadata = {
  title: "You're invited",
  robots: { index: false, follow: false },
  // The token is in the URL: never send it to other sites as a referrer.
  referrer: "no-referrer",
};

/** A guest's personal invitation (PRD 9.9–9.11). No sign-in. */
export default function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  return (
    <div data-theme="light">
      <IconFont />
      <Suspense
        fallback={
          <div className="flex min-h-dvh items-center justify-center bg-background">
            <Spinner label="Opening your invitation" />
          </div>
        }
      >
        <Invitation params={params} />
      </Suspense>
    </div>
  );
}

async function Invitation({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  // Always the latest reply and events: render per request.
  await connection();
  const forwarded = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim();
  const views = await consumeRateLimit(INVITATION_VIEW_PER_IP, forwarded || "unknown");
  if (!views.allowed) return <InvitationBusy />;
  const invitation = await getPublicInvitation(token).catch((error: unknown) => {
    if (error instanceof AppError && error.code === "NOT_FOUND") return null;
    throw error;
  });
  if (!invitation) return <InvitationUnavailable />;
  return <InvitationView key={invitation.version} token={token} invitation={invitation} />;
}

function InvitationBusy() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-4 text-center text-fg">
      <p className="max-w-sm">
        Too many requests. Please wait a minute and open your invitation again.
      </p>
    </main>
  );
}
